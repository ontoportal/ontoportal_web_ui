import { Controller } from "@hotwired/stimulus"
import { UseModal } from "../../mixins/useModal"

export default class extends Controller {
    static values = {
        targetModal: { type: String, default: '#projectSummaryModal' }
    }

    connect() {
        this.modal = new UseModal()
        this.boundHide = this.hide.bind(this)

        this.modal.onClose(this.element, this.boundHide)
        // the modal is opened with jQuery (Bootstrap 4), its events don't reach native listeners
        this.setupModalObserver()
    }

    setupModalObserver() {
        const modalElement = document.querySelector(this.targetModalValue)
        if (!modalElement) return
        
        this.modalObserver = new MutationObserver(() => {
            if (modalElement.classList.contains('show')) {
                setTimeout(() => {
                    this.populateSummary()
                    this.validateRequiredFields()
                }, 50)
            }
        })
        
        this.modalObserver.observe(modalElement, { attributes: true })
    }

    disconnect() {
        this.modal.onCloseRemoveEvent(this.element, this.boundHide)

        if (this.modalObserver) {
            this.modalObserver.disconnect()
        }
    }

    cancel(event) {
        event.preventDefault()
        this.hide()
    }

    confirm(event) {
        event.preventDefault()
        
        if (this.validateRequiredFields()) {
            const form = document.querySelector('form#new_project')
            if (form) form.requestSubmit()
        }
    }

    hide() {
        const target = document.querySelector(this.targetModalValue)
        if (target) this.modal.hideModal(target)
    }

    populateSummary() {
        const getByName = (name) => {
            const el = document.querySelector(`[name="${name}"]`)
            return el ? (el.value?.trim() ? el.value : "/") : "/"
        }
        
        this.updateSummaryField('title', getByName('project[name]'))
        this.updateSummaryField('acronym', getByName('project[acronym]'))
        this.updateSummaryField('description', getByName('project[description]'))
        this.updateSummaryField('start-date', getByName('project[start_date]'))
        this.updateSummaryField('end-date', getByName('project[end_date]'))
        this.updateSummaryField('homepage', getByName('project[homePage]'))
        this.updateSummaryField('grant-number', getByName('project[grant_number]'))
        
        this.updateKeywordsField()
        this.updateContactField()
        this.updateOrganizationField()
        this.updateFunderField()
        this.updateLogoDisplay()
        this.updateOntologiesList()
    }
    
    updateKeywordsField() {
        const keywordsSelect = document.querySelector('[name="project[keywords][]"]')
        let keywordsValue = "/"
        
        if (keywordsSelect) {
            if (keywordsSelect.selectedOptions?.length > 0) {
                keywordsValue = Array.from(keywordsSelect.selectedOptions)
                    .map(opt => opt.textContent.trim())
                    .filter(Boolean)
                    .join(', ')
            } else if (keywordsSelect.value) {
                keywordsValue = keywordsSelect.value
            }
        }
        
        this.updateSummaryField('keywords', keywordsValue)
    }
    
    updateContactField() {
        const contactChips = document.querySelectorAll('.contact-project-input-field .agent-chip-name')
        let contactValue = "/"
        
        if (contactChips.length > 0) {
            contactValue = Array.from(contactChips)
                .map(chip => chip.textContent.trim())
                .filter(Boolean)
                .join(', ')
        }
        
        this.updateSummaryField('contact', contactValue || "/")
    }
    
    updateOrganizationField() {
        const orgChip = document.querySelector('.organization-project-input-field .agent-chip-name')
        this.updateSummaryField('organization', orgChip?.textContent.trim() || "/")
    }
    
    updateFunderField() {
        const funderDisplayInput = document.querySelector('input[name="project_funder_display"]')
        if (funderDisplayInput?.value.trim()) {
            this.updateSummaryField('funder', funderDisplayInput.value.trim())
        }
    }
    
    updateLogoDisplay() {
        const logoUrl = document.querySelector('[name="project[logo]"]')?.value.trim()
        const logoImg = document.getElementById('summary-logo-img')
        
        if (logoImg) {
            logoImg.src = (logoUrl && logoUrl !== "/") ? logoUrl : "/"
            logoImg.style.display = (logoUrl && logoUrl !== "/") ? "inline-block" : "none"
        }
    }
    
    updateOntologiesList() {
        const ontologySelect = document.querySelector('[name="project[ontologyUsed][]"], #project_ontologies')
        const ontologiesElement = document.querySelector('#summary-ontologies')
        if (!ontologiesElement) return

        const names = Array.from(ontologySelect?.selectedOptions || []).map(option => option.textContent)
        ontologiesElement.replaceChildren(...(names.length > 0 ? names : ['/']).map(name => {
            const item = document.createElement('li')
            item.textContent = name
            if (names.length === 0) item.classList.add('text-muted')
            return item
        }))
    }

    // Quick checks before submitting; the API validates the values (acronym, homepage, dates) and its errors are shown on the form
    validateRequiredFields() {
        const requiredFields = [
            { name: 'project[name]', summaryId: 'title', errorId: 'title-error' },
            { name: 'project[acronym]', summaryId: 'acronym', errorId: 'acronym-error' },
            { name: 'project[description]', summaryId: 'description', errorId: 'description-error' },
            { name: 'project[homePage]', summaryId: 'homepage', errorId: 'homepage-error' }
        ]

        this.clearValidationWarnings()
        let hasErrors = false

        requiredFields.forEach(field => {
            if (!document.querySelector(`[name="${field.name}"]`)?.value?.trim()) {
                this.showFieldError(field.summaryId, field.errorId)
                hasErrors = true
            }
        })

        const ontologySelect = document.querySelector('[name="project[ontologyUsed][]"], #project_ontologies')
        if (!(ontologySelect?.selectedOptions?.length > 0)) {
            this.showFieldError('ontologies', 'ontologies-error')
            hasErrors = true
        }

        const keywordsSelect = document.querySelector('[name="project[keywords][]"]')
        if (!(keywordsSelect?.selectedOptions?.length > 0 || keywordsSelect?.value?.trim())) {
            this.showFieldError('keywords', 'keywords-error')
            hasErrors = true
        }

        const startDate = document.querySelector('[name="project[start_date]"]')?.value
        const endDate = document.querySelector('[name="project[end_date]"]')?.value
        if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
            this.showFieldError('end-date', 'date-range-error')
            hasErrors = true
        }

        if (hasErrors) {
            this.showValidationAlert()
            const confirmBtn = document.querySelector('#submit-project-btn')
            if (confirmBtn) confirmBtn.disabled = true
        }

        return !hasErrors
    }

    showFieldError(summaryId, errorId) {
        const summaryEl = document.querySelector(`#summary-${summaryId}`)
        if (summaryEl) {
            summaryEl.classList.add('text-danger')
        }
        
        const errorEl = document.querySelector(`#${errorId}`)
        if (errorEl) {
            errorEl.classList.remove('d-none')
        }
    }
    
    showValidationAlert() {
        const alertContainer = document.querySelector('#validation-alert-container')
        if (alertContainer) {
            alertContainer.classList.remove('d-none')
        }
    }
    
    clearValidationWarnings() {
        const alertContainer = document.querySelector('#validation-alert-container')
        if (alertContainer) {
            alertContainer.classList.add('d-none')
        }
        
        const errorMessages = document.querySelectorAll('.invalid-feedback')
        errorMessages.forEach(el => {
            el.classList.add('d-none')
        })
        
        const highlightedElements = document.querySelectorAll('[id^="summary-"].text-danger')
        highlightedElements.forEach(el => {
            el.classList.remove('text-danger')
        })
        
        const confirmBtn = document.querySelector('#submit-project-btn')
        if (confirmBtn) {
            confirmBtn.disabled = false
        }
    }    

    updateSummaryField(id, value) {
        if (id === 'homepage') {
            const element = document.querySelector(`#summary-homepage`)
            if (element) {
                element.textContent = value
                element.href = (value && value !== "/" ? value : "#")
                element.target = "_blank"
            }
            return
        }
        
        const element = document.querySelector(`#summary-${id}`) ||
                        document.querySelector(`[id="summary-${id}"]`) ||
                        document.querySelector(`[data-summary-id="${id}"]`)
        if (element) {
            element.textContent = value
        }
    }
}