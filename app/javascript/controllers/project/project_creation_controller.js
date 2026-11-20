import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = [
    "name", "acronym", "description", "startDate", "endDate",
    "homePage", "keywords", "grantNumber", "funder"
  ]

  static values = {
    autoFilledLabel: { type: String, default: 'Auto-filled' }
  }

  connect() {
    // The funded project picked in the search step, kept for this page only
    this.selectedProject = null
    this.appliedProject = null

    this.boundProjectTypeSelection = this.handleProjectTypeSelection.bind(this)
    this.boundProjectSelection = this.handleProjectSelection.bind(this)
    this.boundFundingSourceChange = this.handleFundingSourceChange.bind(this)
    this.boundPopulateProjectForm = this.populateProjectForm.bind(this)
    this.boundUpdateLogoPreview = this.updateLogoPreview.bind(this)

    document.addEventListener('project-type-selected', this.boundProjectTypeSelection)
    document.addEventListener("project-selected", this.boundProjectSelection)
    document.addEventListener("funding-source-changed", this.boundFundingSourceChange)
    document.addEventListener("progress-pages:page-shown", this.boundPopulateProjectForm)

    this.setupLogoPreview()

    // The funding source controller may have connected before this one and its event was missed
    const fundingSourceSelect = document.querySelector('[data-funding-source-selection-target="sourceSelect"]')
    if (fundingSourceSelect?.value === 'not_funded') this.hideFundingFields()
  }
  
  disconnect() {
    document.removeEventListener('project-type-selected', this.boundProjectTypeSelection)
    document.removeEventListener("project-selected", this.boundProjectSelection)
    document.removeEventListener("funding-source-changed", this.boundFundingSourceChange)
    document.removeEventListener("progress-pages:page-shown", this.boundPopulateProjectForm)

    const logoInput = this.element.querySelector('input[name="project[logo]"]')
    if (logoInput) logoInput.removeEventListener('input', this.boundUpdateLogoPreview)
  }

  setupLogoPreview() {
    const logoUrlContainer = this.element.querySelector('.logo-url-container')
    if (!logoUrlContainer) return
    
    const logoInput = logoUrlContainer.querySelector('input[name="project[logo]"]')
    if (!logoInput) return
    
    logoInput.setAttribute('data-project-creation-target', 'logoInput')
    logoInput.addEventListener('input', this.boundUpdateLogoPreview)
    if (logoInput.value) setTimeout(() => this.updateLogoPreview(), 100)
  }
  
  handleProjectSelection(event) {
    if (!event.detail?.projectData) return

    this.selectedProject = event.detail.projectData

    const projectTypeField = document.querySelector('[data-project-creation-target="projectTypeField"]')
    if (projectTypeField) projectTypeField.value = 'funded'
  }

  handleFundingSourceChange() {
    this.selectedProject = null
    this.clearAutoFilledFields()
  }

  // Called when a page of the wizard is shown, fills the form only with a newly selected funded project
  populateProjectForm() {
    if (this.element.dataset.mode !== "create") return
    if (!this.selectedProject || this.selectedProject === this.appliedProject) return

    this.clearFormFields()
    this.makeFieldsEditable()
    this.populateFundedProjectData(this.selectedProject)
    this.appliedProject = this.selectedProject
  }

  // Only undo what was filled from a funded project, never what the user typed or the server rendered
  clearAutoFilledFields() {
    if (!this.appliedProject) return

    this.clearFormFields()
    this.makeFieldsEditable()
    this.appliedProject = null
  }

  clearFormFields() {
    const fields = [
      'name', 'acronym', 'description', 'homePage', 'grantNumber'
    ]
    
    fields.forEach(field => {
      if (this[`has${field.charAt(0).toUpperCase() + field.slice(1)}Target`]) {
        this.fillField(this[`${field}Target`], "")
      }
    })
    
    if (this.hasStartDateTarget) this.fillDateField(this.startDateTarget, "")
    if (this.hasEndDateTarget) this.fillDateField(this.endDateTarget, "")

    // everything populateFundedProjectData can fill
    this.populateKeywordsData({ keywords: [] })
    this.populateOrganizationData({})
    this.populateFunderData({ funder: { id: "", name: "" } })
    this.setSourceField({ source: "" })
  }

  makeFieldsEditable() {
    const editableFields = ['acronym', 'grantNumber', 'funder']
    editableFields.forEach(field => {
      if (this[`has${field.charAt(0).toUpperCase() + field.slice(1)}Target`]) {
        this.makeFieldEditable(this[`${field}Target`])
      }
    })
  }

  populateFundedProjectData(projectData) {
    const fieldMappings = {
      name: 'name',
      acronym: 'acronym', 
      description: 'description',
      homePage: 'homePage',
      grantNumber: 'grant_number'
    }

    Object.entries(fieldMappings).forEach(([targetField, dataField]) => {
      if (this[`has${targetField.charAt(0).toUpperCase() + targetField.slice(1)}Target`]) {
        this.fillField(this[`${targetField}Target`], projectData[dataField] || "")
      }
    })

    if (this.hasStartDateTarget) this.fillDateField(this.startDateTarget, projectData.start_date || "")
    if (this.hasEndDateTarget) this.fillDateField(this.endDateTarget, projectData.end_date || "")

    this.populateFunderData(projectData)
    this.populateOrganizationData(projectData)
    this.populateKeywordsData(projectData)
    this.setSourceField(projectData)
    this.makeReadOnlyFields()
  }

  populateFunderData(projectData) {
    if (projectData.funder && this.hasFunderTarget) {
      const funderInput = this.funderTarget.querySelector('input[name="project_funder_display"]')
      const funderIdField = document.getElementById("project_funders_attributes_0_id")
      
      if (funderIdField) funderIdField.value = projectData.funder['@id'] || projectData.funder.id || ""
      if (funderInput) {
        funderInput.value = projectData.funder.name || ""
        funderInput.readOnly = Boolean(projectData.funder.name)
      }
    }
  }

  populateOrganizationData(projectData) {
    const organizationField = this.element.querySelector('.organization-project-input-field')
    const searchInput = organizationField?.querySelector('input[type="text"]')
    
    if (searchInput) {
      searchInput.value = ""
      this.triggerInputEvents(searchInput)
      
      if (projectData.organization?.name) {
        searchInput.value = projectData.organization.name
        this.triggerInputEvents(searchInput)
      }
    }
  }

  populateKeywordsData(projectData) {
    if (!this.hasKeywordsTarget) return
    
    const select = this.keywordsTarget.querySelector('select')
    if (!select) return
    
    select.innerHTML = ''
    const allKeywords = projectData.all_keywords || projectData.keywords || []
    const selectedKeywords = projectData.keywords || []
    
    allKeywords.forEach(keyword => {
      const option = document.createElement('option')
      option.value = keyword
      option.text = keyword
      if (selectedKeywords.includes(keyword)) option.selected = true
      select.appendChild(option)
    })
    
    if (select.tomselect) {
      select.tomselect.clear()
      allKeywords.forEach(keyword => {
        if (!select.tomselect.options[keyword]) {
          select.tomselect.addOption({ value: keyword, text: keyword })
        }
      })
      select.tomselect.setValue(selectedKeywords)
    } else {
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }

  setSourceField(projectData) {
    const sourceField = document.getElementById('project_source')
    if (sourceField) sourceField.value = projectData.source || ""
  }

  makeReadOnlyFields() {
    const readOnlyFields = ['acronym', 'grantNumber', 'funder']
    readOnlyFields.forEach(field => {
      if (this[`has${field.charAt(0).toUpperCase() + field.slice(1)}Target`]) {
        this.makeFieldReadOnly(this[`${field}Target`])
      }
    })
  }

  triggerInputEvents(element) {
    element.dispatchEvent(new Event('change', { bubbles: true }))
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
  
  makeFieldReadOnly(targetElement) {
    if (!targetElement) return
    
    const input = targetElement.querySelector('input, textarea')
    if (!input) return
    
    input.setAttribute('readonly', 'readonly')
    input.readOnly = true
    input.classList.add('bg-light')
    
    const container = targetElement.closest('.upload-ontology-input-field-container')
    if (container) {
      container.classList.add('readonly-field')
      this.addAutoFilledBadge(container)
    }
  }

  addAutoFilledBadge(container) {
    const label = container.querySelector('label, .text-input-label')
    if (label && !label.querySelector('.badge')) {
      const badge = document.createElement('span')
      badge.className = 'badge badge-secondary ml-2'
      badge.textContent = this.autoFilledLabelValue
      label.appendChild(badge)
    }
  }
  
  makeFieldEditable(targetElement) {
    if (!targetElement) return
    
    const input = targetElement.querySelector('input, textarea')
    if (!input) return
    
    input.removeAttribute('readonly')
    input.readOnly = false
    input.classList.remove('bg-light')
    
    const container = targetElement.closest('.upload-ontology-input-field-container')
    if (container) {
      container.classList.remove('readonly-field')
      const badge = container.querySelector('label .badge, .text-input-label .badge')
      if (badge) badge.remove()
    }
  }
  
  fillField(targetElement, value) {
    const input = targetElement.querySelector('input, textarea, select')
    if (input) {
      input.value = value
      this.triggerInputEvents(input)
    }
  }
  
  fillDateField(targetElement, dateValue) {
    const formattedDate = dateValue.includes('T') ? dateValue.split('T')[0] : dateValue
    const input = targetElement.querySelector('input[type="date"]')
    if (input) {
      input.value = formattedDate
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }

  updateLogoPreview() {
    const logoInput = this.element.querySelector('[data-project-creation-target="logoInput"]')
    if (!logoInput) return
    
    const url = logoInput.value.trim()
    const previewImg = this.element.querySelector('[data-project-creation-target="logoPreview"]')
    const placeholder = this.element.querySelector('[data-project-creation-target="logoPlaceholder"]')
    
    if (!previewImg || !placeholder) return
    
    if (url) {
      previewImg.src = url
      previewImg.onload = () => {
        previewImg.classList.remove('d-none')
        placeholder.classList.add('d-none')
      }
      previewImg.onerror = () => {
        previewImg.classList.add('d-none')
        placeholder.classList.remove('d-none')
      }
    } else {
      previewImg.classList.add('d-none')
      placeholder.classList.remove('d-none')
    }
  }
  
  handleProjectTypeSelection(event) {
    const { projectType } = event.detail
    
    if (projectType === 'not_funded') {
      this.selectedProject = null
      this.clearAutoFilledFields()
      this.hideFundingFields()
    } else {
      this.showFundingFields()
    }
  }

  hideFundingFields() {
    const fundingFields = document.querySelectorAll('.funding-related-field')
    fundingFields.forEach(field => field.classList.add('d-none'))
  }

  showFundingFields() {
    const fundingFields = document.querySelectorAll('.funding-related-field')
    fundingFields.forEach(field => field.classList.remove('d-none'))
  }
}