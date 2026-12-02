import { Controller } from "@hotwired/stimulus"

// Connects to data-controller="project-creation"
// Owns the project form: on the new page it wraps the whole wizard (funding source, funded project search, form),
// on the edit page only the form.
export default class extends Controller {
  static targets = [
    "sourceSelect", "search", "projectType", "source",
    "name", "acronym", "description", "startDate", "endDate", "homePage", "keywords", "organization",
    "fundingFields", "grantNumber", "funder",
    "logoPreview", "logoPlaceholder"
  ]

  static values = { mode: { type: String, default: "create" } }

  // fields filled from a funded project that the user can't change
  static lockedFields = ["acronym", "grantNumber", "funder"]

  connect() {
    // the funded project picked in the search step, kept for this page only
    this.selectedProject = null
    this.appliedProject = null
    this.applySource()
  }

  // The funding source select changed
  changeSource() {
    this.selectedProject = null
    this.clearAutoFilledFields()
    this.applySource()
  }

  // project-search:selected
  selectProject(event) {
    this.selectedProject = event.detail.project
    this.projectTypeTarget.value = "funded"
  }

  // progress-pages:page-shown, fills the form only with a newly selected funded project
  populateProjectForm() {
    if (this.modeValue !== "create") return
    if (!this.selectedProject || this.selectedProject === this.appliedProject) return

    this.clearFormFields()
    this.unlockFields()
    this.fillFromFundedProject(this.selectedProject)
    this.appliedProject = this.selectedProject
  }

  updateLogoPreview(event) {
    if (!this.hasLogoPreviewTarget || !this.hasLogoPlaceholderTarget) return

    const url = event.target.value.trim()
    const showPreview = (visible) => {
      this.logoPreviewTarget.classList.toggle("d-none", !visible)
      this.logoPlaceholderTarget.classList.toggle("d-none", visible)
    }

    if (!url) return showPreview(false)

    this.logoPreviewTarget.onload = () => showPreview(true)
    this.logoPreviewTarget.onerror = () => showPreview(false)
    this.logoPreviewTarget.src = url
  }

  applySource() {
    if (!this.hasSourceSelectTarget) return

    const source = this.sourceSelectTarget.value
    const funded = source !== "not_funded"

    this.projectTypeTarget.value = funded ? "funded" : "not_funded"
    if (this.hasSearchTarget) {
      this.searchTarget.classList.toggle("d-none", !funded)
      if (funded) this.searchTarget.dataset.projectSearchApiValue = source
    }
    this.fundingFieldsTargets.forEach(field => field.classList.toggle("d-none", !funded))

    if (!funded) {
      // a non funded project has no source, grant or funder
      this.sourceTarget.value = ""
      this.fillField("grantNumber", "")
      this.fillFunder({ id: "", name: "" })
    }
  }

  // Only undo what was filled from a funded project, never what the user typed or the server rendered
  clearAutoFilledFields() {
    if (!this.appliedProject) return

    this.clearFormFields()
    this.unlockFields()
    this.appliedProject = null
  }

  clearFormFields() {
    this.fillFromFundedProject({}, { lock: false })
  }

  fillFromFundedProject(project, { lock = true } = {}) {
    this.fillField("name", project.name)
    this.fillField("acronym", project.acronym)
    this.fillField("description", project.description)
    this.fillField("homePage", project.homePage)
    this.fillField("grantNumber", project.grant_number)
    this.fillDate("startDate", project.start_date)
    this.fillDate("endDate", project.end_date)
    this.fillFunder(project.funder || { id: "", name: "" })
    this.fillOrganization(project.organization?.name)
    this.fillKeywords(project.all_keywords || project.keywords || [], project.keywords || [])
    this.sourceTarget.value = project.source || ""

    if (lock) this.lockFields()
  }

  fillField(name, value) {
    const input = this.inputOf(name, "input, textarea, select")
    if (!input) return

    input.value = value || ""
    this.triggerInputEvents(input)
  }

  fillDate(name, value) {
    const input = this.inputOf(name, 'input[type="date"]')
    if (!input) return

    input.value = (value || "").split("T")[0]
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }

  fillFunder(funder) {
    if (!this.hasFunderTarget) return

    const idInput = this.funderTarget.querySelector('input[name="project[funders_attributes][0][id]"]')
    const nameInput = this.funderTarget.querySelector('input[name="project_funder_display"]')
    if (idInput) idInput.value = funder["@id"] || funder.id || ""
    if (nameInput) nameInput.value = funder.name || ""
  }

  fillOrganization(name) {
    const searchInput = this.inputOf("organization", 'input[type="text"]')
    if (!searchInput) return

    searchInput.value = name || ""
    if (name) {
      // shows the matching agents so the user picks the organization
      this.triggerInputEvents(searchInput)
    } else {
      // an empty agent search fails, only close the results
      searchInput.dispatchEvent(new Event("blur"))
    }
  }

  fillKeywords(allKeywords, selectedKeywords) {
    const select = this.inputOf("keywords", "select")
    if (!select) return

    select.replaceChildren(...allKeywords.map(keyword => new Option(keyword, keyword, false, selectedKeywords.includes(keyword))))

    const tomSelect = select.tomselect
    if (!tomSelect) {
      select.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
    tomSelect.clear()
    allKeywords.forEach(keyword => {
      if (!tomSelect.options[keyword]) tomSelect.addOption({ value: keyword, text: keyword })
    })
    tomSelect.setValue(selectedKeywords)
  }

  lockFields() {
    this.constructor.lockedFields.forEach(name => this.setLocked(name, true))
  }

  unlockFields() {
    this.constructor.lockedFields.forEach(name => this.setLocked(name, false))
  }

  setLocked(name, locked) {
    const input = this.inputOf(name, 'input:not([type="hidden"]), textarea')
    if (!input) return

    input.readOnly = locked
    input.classList.toggle("bg-light", locked)
  }

  inputOf(name, selector) {
    return this.targets.find(name)?.querySelector(selector)
  }

  triggerInputEvents(element) {
    element.dispatchEvent(new Event("change", { bubbles: true }))
    element.dispatchEvent(new Event("input", { bubbles: true }))
  }
}
