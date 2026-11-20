module OntologyUpdater
  extend ActiveSupport::Concern
  include SubmissionUpdater
  include TurboHelper

  def update_existent_ontology(acronym)
    @ontology = LinkedData::Client::Models::Ontology.find_by_acronym(acronym).first
    return [nil, nil, nil] if @ontology.nil?

    new_values = ontology_params
    project_messages = { success: [], warning: [] }
    
    if params[:ontology].key?(:projects)
      project_messages = handle_project_updates(new_values[:projects] || [])
      new_values = new_values.except(:projects)
    end

    filtered_values = new_values.reject { |k, v| v.blank? || (v.is_a?(Array) && v.all?(&:blank?)) }
    
    result = true
    if filtered_values.present?
      filtered_values.each do |key, values|
        if values.is_a?(Array)
          values = values.reject(&:blank?)
        end
        @ontology.send("#{key}=", values)
      rescue StandardError => e
        next
      end
      
      begin
        result = @ontology.update(values: filtered_values, cache_refresh_all: false)
      rescue StandardError => e
        result = false
      end
    end

    [@ontology, result, project_messages]
  end

  private

  def handle_project_updates(new_project_acronyms)
    return { success: [], warning: [] } unless @ontology

    new_acronyms = Array(new_project_acronyms).reject(&:blank?).map { |p| p.to_s.split('/').last }
    old_acronyms = load_ontology_projects(@ontology).map { |uri| uri.split('/').last }

    warnings = (new_acronyms - old_acronyms).filter_map { |acronym| update_ontology_project(acronym, :add) }
    warnings += (old_acronyms - new_acronyms).filter_map { |acronym| update_ontology_project(acronym, :remove) }

    { success: [], warning: warnings }
  end

  # The API lets the ontology administrators add or remove their ontology in any project, returns a warning if it failed
  def update_ontology_project(project_acronym, action)
    path = "/ontologies/#{@ontology.acronym}/projects/#{CGI.escape(project_acronym)}"
    response = action == :add ? LinkedData::Client::HTTP.put(path, {}) : LinkedData::Client::HTTP.delete(path)
    return nil unless response_error?(response)

    reason = error_messages(response_errors(response)).join(', ')
    t("submissions.project_updates.#{action}_failed", project: project_acronym, reason: reason)
  rescue StandardError => e
    t("submissions.project_updates.#{action}_failed", project: project_acronym, reason: e.message)
  end

  # API errors come as nested hashes or structs depending on the client call, keep only the messages
  def error_messages(errors)
    case errors
    when Hash then errors.values.flat_map { |e| error_messages(e) }
    when OpenStruct then error_messages(errors.to_h)
    when Array then errors.flat_map { |e| error_messages(e) }
    else [errors.to_s]
    end
  end

  def load_ontology_projects(ontology)
    full_ontology = LinkedData::Client::Models::Ontology.find_by_acronym(ontology.acronym, include: 'projects').first
    Array(full_ontology&.projects).compact.select { |p| p.is_a?(String) }
  rescue
    []
  end

  public

  def ontology_from_params
    ontology = LinkedData::Client::Models::Ontology.new(values: ontology_params)
    ontology.viewOf = nil unless ontology.isView
    ontology
  end

  def ontology_params
    return {} unless params[:ontology]

    p = params.require(:ontology).permit(:name, :acronym, { administeredBy: [] }, :viewingRestriction, { acl: [] },
                                         { hasDomain: [] }, :viewOf, :isView, :subscribe_notifications, { group: [] }, { sampleQueries: [] }, { projects: [] })

    p[:administeredBy].reject!(&:blank?) if p[:administeredBy]
    # p[:acl].reject!(&:blank?)
    p[:hasDomain].reject!(&:blank?) if p[:hasDomain]
    p[:group].reject!(&:blank?) if p[:group]
    p[:projects].reject!(&:blank?) if p[:projects]
    p[:viewOf] = '' if p.key?(:viewOf) && !p.key?(:isView)
    p.to_h
  end

  def show_new_errors(object, redirection = 'ontologies/new')
    @ontologies = LinkedData::Client::Models::Ontology.all(include: 'acronym', include_views: true, display_links: false, display_context: false)
    @categories = LinkedData::Client::Models::Category.all
    @groups = LinkedData::Client::Models::Group.all(display_links: false, display_context: false)
    @user_select_list = LinkedData::Client::Models::User.all.map { |u| [u.username, u.id] }
    @user_select_list.sort! { |a, b| a[1].downcase <=> b[1].downcase }
    @errors = response_errors(object)
    @selected_attributes = (Array(errors_attributes) + Array(params[:submission]&.keys)).uniq
    @ontology = ontology_from_params if @ontology.nil?

    @submission = submission_from_params(params[:submission]) if params[:submission] && (@submission.nil? || @submission.errors)
    
    reset_agent_attributes
    if redirection.is_a?(Hash) && redirection[:id]
      render_turbo_stream replace(redirection[:id], partial: redirection[:partial])
    else
      render redirection, status: 422
    end
  end

  def errors_attributes
    @errors = @errors[:error] if @errors && @errors[:error]
    @errors.keys.map(&:to_s) if @errors.is_a?(Hash)
  end

  def new_submission_hash(ontology, submission = nil)
    @submission = submission
    new_submission_params = submission_params(params[:submission])

    if @submission
      old_submission_values = @submission.to_hash.delete_if {  |k, v| !copyable_submission_params?(k, v)}
      new_submission_params = ActionController::Parameters.new(old_submission_values.merge(new_submission_params))
      new_submission_params = submission_params(new_submission_params)
    end

    new_submission_params.delete 'submissionId'
    new_submission_params[:ontology] = ontology.acronym
    ActionController::Parameters.new(new_submission_params)
  end

  def update_submission_hash(acronym)
    submission_params = submission_params(params[:submission])
    submission_params[:ontology] = acronym
    submission_params
  end

  private

  def reset_agent_attributes
    helpers.agent_attributes.each do |attr|
      current_val = @submission[attr]
      new_values = Array(current_val).map do |x|
        next x if x.is_a?(LinkedData::Client::Models::Agent)
        LinkedData::Client::Models::Agent.find(x.split('/').last)
      end

      new_values = new_values.first unless current_val.is_a?(Array)

      @submission[attr] = new_values
    end
  end

  def copyable_submission_params?(key, value)
    return false if value.nil? || (value.respond_to?(:empty?) && value.empty?)

    attr_to_not_copy = [:versionIRI, :version, :deprecated, :valid, :curatedOn,
                        :pullLocation, :uploadFilePath, :masterFileName, :metadataVoc, :hasPriorVersion,
                        :creationDate, :submissionStatus]

    !attr_to_not_copy.include?(key.to_sym)
  end
end