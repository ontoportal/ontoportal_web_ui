class ProjectsController < ApplicationController
  include ProjectFilter
  include ProjectUpdater

  layout :determine_layout

  before_action :check_projects_enabled
  before_action :redirect_to_login_unless_logged_in, only: [:new, :create, :edit, :update, :destroy]
  before_action :load_project_and_authorize_edition, only: [:edit, :update, :destroy]

  # GET /projects, the list is loaded by projects_filter
  def index
    load_projects
    load_project_facets
    @search = params[:search] || ''
    @active_only = params[:active_only] == 'true'
    @funded_only = params[:funded_only] == 'true'
    @sort_by = params[:sort_by] || 'name'
    @sorts_options = projects_sort_options
  end

  def projects_filter
    load_projects
    render partial: 'projects_list', locals: { projects: filter_projects(@projects) }
  end

  def show
    @project = find_project_or_redirect
    return unless @project

    @dates_properties = { start_date: @project.start_date, end_date: @project.end_date }.compact_blank
    ontologies = (LinkedData::Client::Models::Ontology.all(include_views: true) || []).index_by(&:id)
    @ontologies_used = Array(@project.ontologyUsed).filter_map { |id| ontologies[id] }
                                                   .map { |ont| { 'name' => ont.name, 'acronym' => ont.acronym } }
                                                   .sort_by { |ont| ont['name'].downcase }
  end

  def new
    @project = LinkedData::Client::Models::Project.new
  end

  def edit
  end

  def create
    @project = LinkedData::Client::Models::Project.new(values: project_creation_values)
    response = @project.save

    if response_success?(response)
      redirect_to project_path(@project.acronym), notice: t('projects.project_successfully_created')
    else
      @errors = project_errors(response)
      render :new
    end
  end

  def update
    values = project_update_values
    response = @project.update(values: values)

    if response_success?(response)
      redirect_to project_path(@project.acronym), notice: t('projects.project_successfully_updated')
    else
      @errors = project_errors(response)
      render_edit_with(values)
    end
  rescue StandardError => e
    @errors = { error: t('projects.error_update_project', message: e.message) }
    render_edit_with(values)
  end

  def destroy
    response = @project.delete

    if response_success?(response)
      redirect_to projects_path, notice: t('projects.project_successfully_deleted')
    else
      redirect_to project_path(@project.acronym), alert: t('projects.error_delete_project', errors: response_errors(response).values.join(', '))
    end
  end

  # Projects proposed by the projects input of the ontology form
  def ajax_projects
    query = params[:query].to_s.strip.downcase
    projects = LinkedData::Client::Models::Project.all || []
    if query.present?
      projects = projects.select do |project|
        [project.name, project.acronym, project.description].any? { |text| text.to_s.downcase.include?(query) }
      end
    end

    limit = params[:limit].presence&.to_i || 20
    render json: projects.first(limit).map { |project| { value: project.acronym, text: "#{project.name} (#{project.acronym})" } }
  end

  # Funded projects found by the API connectors (CORDIS, ANR, ...)
  def search_external_projects
    if params[:source].blank? || params[:term].blank?
      return render json: external_search_response(t('projects.search.missing_parameters'))
    end

    search_type = params[:type] == 'id' ? :id : :acronym
    body = JSON.parse(LinkedData::Client::HTTP.get("#{rest_url}/connector/projects",
                                                    { source: params[:source], search_type => params[:term] }, raw: true))

    if body.is_a?(Hash) && body['collection']
      projects = body['collection']
      render json: external_search_response(t('projects.search.found_projects', count: projects.size), projects)
    elsif body.is_a?(Hash) && body['status'].to_i == 404
      render json: external_search_response(t('projects.search.no_projects_found_criteria'))
    elsif body.is_a?(Hash) && body['status'].to_i == 400
      reason = Array(body['errors']).map { |error| error.is_a?(Hash) ? error['error'] : error }.compact.join(', ')
      render json: external_search_response(t('projects.search.invalid_request', reason: reason))
    else
      render json: external_search_response(t('projects.search.error_occurred'))
    end
  rescue StandardError => e
    Rails.logger.error("External projects search failed: #{e.message}")
    render json: external_search_response(t('projects.search.error_occurred'))
  end

  private

  def external_search_response(message, projects = [])
    { success: projects.any?, results: projects, message: message }
  end

  # Shows the submitted values again in the form
  def render_edit_with(values)
    Hash(values).slice(*FORM_ATTRIBUTES).each { |attribute, value| @project.send("#{attribute}=", value) }
    render :edit
  end

  def check_projects_enabled
    return if helpers.projects_enabled? || current_user_admin?

    redirect_to root_path, alert: t('projects.not_available')
  end

  def redirect_to_login_unless_logged_in
    return unless session[:user].nil?

    back_to = request.get? ? request.fullpath : projects_path
    redirect_to "/login?redirect=#{CGI.escape(back_to)}"
  end

  def load_project_and_authorize_edition
    @project = find_project_or_redirect
    return unless @project

    user = session[:user]
    return if user.admin? || Array(@project.creator).include?(user.id)

    flash[:alert] = t('projects.edit.not_authorized')
    redirect_to project_path(@project.acronym)
  end

  def find_project_or_redirect
    project = LinkedData::Client::Models::Project.find_by_acronym(params[:id])&.first
    return project if project

    flash[:notice] = flash_error(t('projects.project_not_found', id: params[:id]))
    redirect_to projects_path
    nil
  end

  def flash_error(msg)
    html = ''.html_safe
    html << '<span style=color:red;>'.html_safe
    html << msg
    html << '</span>'.html_safe
  end
end
