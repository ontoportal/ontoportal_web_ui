import { Controller } from "@hotwired/stimulus"
import { UseModal } from "../../mixins/useModal"

// Connects to data-controller="project-summary"
// Recap of the new project form shown before it is submitted
export default class extends Controller {
  static values = {
    targetModal: { type: String, default: '#projectSummaryModal' },
    form: { type: String, default: '#new_project' }
  }

  connect() {
    this.modal = new UseModal()
    this.modalElement = document.querySelector(this.targetModalValue)
    this.boundRefresh = this.refresh.bind(this)
    // the modal is opened with jQuery (Bootstrap 4), its events don't reach native listeners
    if (this.modalElement) this.modal.onShow(this.modalElement, this.boundRefresh)
  }

  disconnect() {
    if (this.modalElement) this.modal.onShowRemoveEvent(this.modalElement, this.boundRefresh)
  }

  refresh() {
    this.populateSummary()
    this.validateRequiredFields()
  }

  cancel(event) {
    event.preventDefault()
    this.hide()
  }

  confirm(event) {
    event.preventDefault()
    if (this.validateRequiredFields()) this.form?.requestSubmit()
  }

  hide() {
    if (this.modalElement) this.modal.hideModal(this.modalElement)
  }

  get form() {
    return document.querySelector(this.formValue)
  }

  field(selector) {
    return this.form?.querySelector(selector)
  }

  valueOf(name) {
    return this.field(`[name="${name}"]`)?.value?.trim() || "/"
  }

  populateSummary() {
    this.updateSummaryField('title', this.valueOf('project[name]'))
    this.updateSummaryField('acronym', this.valueOf('project[acronym]'))
    this.updateSummaryField('description', this.valueOf('project[description]'))
    this.updateSummaryField('start-date', this.valueOf('project[start_date]'))
    this.updateSummaryField('end-date', this.valueOf('project[end_date]'))
    this.updateSummaryField('grant-number', this.valueOf('project[grant_number]'))
    this.updateSummaryField('funder', this.valueOf('project_funder_display'))
    this.updateSummaryField('keywords', this.selectedLabels('[name="project[keywords][]"]').join(', ') || "/")
    this.updateSummaryField('contact', this.chipNames('.contact-project-input-field').join(', ') || "/")
    this.updateSummaryField('organization', this.chipNames('.organization-project-input-field')[0] || "/")
    this.updateHomepage(this.valueOf('project[homePage]'))
    this.updateLogo(this.valueOf('project[logo]'))
    this.updateOntologiesList()
  }

  selectedLabels(selector) {
    return Array.from(this.field(selector)?.selectedOptions || []).map(option => option.textContent.trim()).filter(Boolean)
  }

  chipNames(containerSelector) {
    return Array.from(this.form?.querySelectorAll(`${containerSelector} .agent-chip-name`) || [])
      .map(chip => chip.textContent.trim())
      .filter(Boolean)
  }

  updateHomepage(url) {
    const link = this.element.querySelector('#summary-homepage')
    if (!link) return

    link.textContent = url
    // only web links are links, like on the project page
    link.href = /^https?:\/\//i.test(url) ? url : "#"
  }

  updateLogo(url) {
    const logo = this.element.querySelector('#summary-logo-img')
    if (!logo) return

    const hasLogo = url !== "/"
    if (hasLogo) logo.src = url
    else logo.removeAttribute('src')
    logo.classList.toggle('d-none', !hasLogo)
  }

  updateOntologiesList() {
    const list = this.element.querySelector('#summary-ontologies')
    if (!list) return

    const names = this.selectedLabels('[name="project[ontologyUsed][]"]')
    list.replaceChildren(...(names.length > 0 ? names : ['/']).map(name => {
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
    const fail = (summaryId, errorId) => {
      this.showFieldError(summaryId, errorId)
      hasErrors = true
    }

    requiredFields.forEach(field => {
      if (this.valueOf(field.name) === "/") fail(field.summaryId, field.errorId)
    })
    if (this.selectedLabels('[name="project[ontologyUsed][]"]').length === 0) fail('ontologies', 'ontologies-error')
    if (this.selectedLabels('[name="project[keywords][]"]').length === 0) fail('keywords', 'keywords-error')

    const startDate = this.field('[name="project[start_date]"]')?.value
    const endDate = this.field('[name="project[end_date]"]')?.value
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) fail('end-date', 'date-range-error')

    if (hasErrors) {
      this.element.querySelector('#validation-alert-container')?.classList.remove('d-none')
      this.confirmButton()?.setAttribute('disabled', 'disabled')
    }
    return !hasErrors
  }

  showFieldError(summaryId, errorId) {
    this.element.querySelector(`#summary-${summaryId}`)?.classList.add('text-danger')
    this.element.querySelector(`#${errorId}`)?.classList.remove('d-none')
  }

  clearValidationWarnings() {
    this.element.querySelector('#validation-alert-container')?.classList.add('d-none')
    this.element.querySelectorAll('.invalid-feedback').forEach(el => el.classList.add('d-none'))
    this.element.querySelectorAll('[id^="summary-"].text-danger').forEach(el => el.classList.remove('text-danger'))
    this.confirmButton()?.removeAttribute('disabled')
  }

  confirmButton() {
    return this.element.querySelector('#submit-project-btn')
  }

  updateSummaryField(id, value) {
    const element = this.element.querySelector(`#summary-${id}`)
    if (element) element.textContent = value
  }
}
