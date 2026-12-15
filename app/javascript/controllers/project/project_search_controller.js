import { Controller } from "@hotwired/stimulus"

// Connects to data-controller="project-search"
// Searches the funded projects of a source (CORDIS, ANR, ...) and dispatches project-search:selected with the picked one
export default class extends Controller {
  static targets = [
    "loading", "errorContainer", "results", "resultsList", "resultsCount",
    "noResults", "projectIdInput", "searchTermInput"
  ]
  static values = {
    api: String,
    messages: { type: Object, default: {} }
  }

  connect() {
    this.currentResults = []
  }

  apiValueChanged() {
    this.resetSearch()
  }

  searchById(event) {
    event.preventDefault()
    const projectId = this.projectIdInputTarget.value.trim()
    if (!projectId) {
      this.showError(this.message('invalidId', "Please enter a valid project ID"))
      return
    }
    this.performSearch(projectId, 'id')
  }

  searchByTerm(event) {
    event.preventDefault()
    const searchTerm = this.searchTermInputTarget.value.trim()
    if (searchTerm.length < 3) {
      this.showError(this.message('shortTerm', "Please enter a valid search term with at least 3 characters"))
      return
    }
    this.performSearch(searchTerm, 'acronym')
  }

  async performSearch(term, type) {
    this.resetSearch()
    this.showLoading()
    const params = new URLSearchParams({ source: this.apiValue, term, type })
    try {
      const response = await fetch(`/projects/search_external?${params}`, {
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        }
      })
      if (!response.ok) throw new Error(`Server responded with status: ${response.status}`)
      const data = await response.json()
      if (!data.success) {
        this.showError(data.message || this.message('requestFailed', "The search request failed"))
      } else if (data.results?.length > 0) {
        this.displayResults(data.results)
      } else {
        this.showNoResults()
      }
    } catch (error) {
      this.showError(this.message('requestFailed', "The search request failed"))
    } finally {
      this.hideLoading()
    }
  }

  showError(message) {
    if (!message) return
    this.errorContainerTarget.classList.remove("d-none")
    const messageElement = this.errorContainerTarget.querySelector('.alert-container .alert-message')
    if (messageElement) messageElement.textContent = message
    this.resultsTarget.classList.add("d-none")
    this.noResultsTarget.classList.add("d-none")
  }

  displayResults(projects) {
    this.currentResults = projects
    this.resultsTarget.classList.remove('d-none')
    this.errorContainerTarget.classList.add('d-none')
    this.noResultsTarget.classList.add('d-none')
    this.resultsCountTarget.textContent = `(${projects.length})`
    this.resultsListTarget.replaceChildren(...projects.map((project, index) => this.createProjectCard(project, index)))
  }

  createProjectCard(project, index) {
    const card = document.createElement("div")
    card.className = "single-project-card p-3 border rounded"
    card.dataset.index = index
    card.dataset.action = "click->project-search#selectProject"
    const acronym = project.acronym || 'N/A'
    const grantNumber = project.grant_number || 'No ID'
    const fullName = project.name || 'Untitled Project'
    const name = fullName.length > 45 ? fullName.substring(0, 45) + '...' : fullName
    card.innerHTML = `
      <div class="d-flex justify-content-between align-items-start">
        <div class="flex-grow-1">
          <div class="d-flex align-items-center mb-1">
            <h5 class="mb-0 me-2">${this.escapeHtml(acronym)}</h5>
            <span class="badge text-bg-light project-id">${this.escapeHtml(grantNumber)}</span>
          </div>
          <div class="project-title" title="${this.escapeHtml(fullName)}">${this.escapeHtml(name)}</div>
          <div class="meta-info small d-flex flex-wrap">
            ${project.organization?.name ? `<span class="me-3"><i class="fas fa-building me-1"></i>${this.escapeHtml(project.organization.name)}</span>` : ''}
            ${project.start_date ? `<span><i class="far fa-calendar-alt me-1"></i>${this.escapeHtml(this.formatDates(project.start_date, project.end_date))}</span>` : ''}
          </div>
        </div>
      </div>
    `
    return card
  }

  selectProject(event) {
    const projectCard = event.currentTarget
    const project = this.currentResults[projectCard.dataset.index]
    if (!project) return

    this.resultsListTarget.querySelectorAll('.single-project-card').forEach(card => card.classList.toggle('selected', card === projectCard))
    this.dispatch('selected', { detail: { project: { ...project, source: this.apiValue || '' } } })
  }

  showLoading() {
    this.loadingTarget.classList.remove("d-none")
  }

  hideLoading() {
    this.loadingTarget.classList.add("d-none")
  }

  resetSearch() {
    this.resultsTarget.classList.add("d-none")
    this.noResultsTarget.classList.add("d-none")
    this.errorContainerTarget.classList.add("d-none")
    const messageElement = this.errorContainerTarget.querySelector('.alert-message')
    if (messageElement) messageElement.textContent = ""
    this.resultsListTarget.replaceChildren()
    this.resultsCountTarget.textContent = ''
    this.currentResults = []
  }

  showNoResults() {
    this.resultsTarget.classList.remove("d-none")
    this.noResultsTarget.classList.remove("d-none")
    this.errorContainerTarget.classList.add("d-none")
    this.resultsCountTarget.textContent = '(0)'
  }

  formatDates(start, end) {
    if (!start) return ''
    const format = (date) => new Date(date).toLocaleDateString()
    return end ? `${format(start)} - ${format(end)}` : format(start)
  }

  message(key, fallback) {
    return this.messagesValue[key] || fallback
  }

  escapeHtml(unsafe) {
    if (!unsafe) return ''
    return String(unsafe)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;")
  }
}
