module ProjectUpdater
  extend ActiveSupport::Concern

  # Attributes edited with the project form
  FORM_ATTRIBUTES = %i[name description homePage keywords logo start_date end_date ontologyUsed].freeze
  # Attributes set when the project is created, read only afterwards
  CREATION_ATTRIBUTES = %i[acronym grant_number source].freeze
  # Form label (projects.form.*) of the attributes the API can reject
  ERROR_LABELS = { name: :title, acronym: :acronym, description: :description, homePage: :homepage,
                   keywords: :keywords, ontologyUsed: :ontologies, start_date: :start_date,
                   end_date: :end_date, logo: :logo_url }.freeze

  private

  def project_creation_values
    values = project_form_values.merge(project_params.to_h.symbolize_keys.slice(*CREATION_ATTRIBUTES))
    values[:creator] = [session[:user].id]
    if params.dig(:project, :project_type) == 'not_funded'
      values.merge!(projectType: 'NonFundedProject', source: nil)
    else
      values.merge!(projectType: 'FundedProject', funder: params.dig(:project, :funders_attributes, '0', :id).presence)
    end
    values.compact
  end

  # Only the attributes of the form are sent, the API keeps the others
  def project_update_values
    project_form_values
  end

  def project_form_values
    values = project_params.to_h.symbolize_keys.slice(*FORM_ATTRIBUTES)
    # always sent so that removing the organization or the last contact is saved
    values[:organization] = organization_id_param.to_s
    values[:contact] = contact_ids_param
    values
  end

  # The agent search input posts the selected agent as project[organization][<input id>][id]
  def organization_id_param
    organization = params.dig(:project, :organization)
    organization = organization.to_unsafe_h if organization.respond_to?(:to_unsafe_h)
    return organization if organization.is_a?(String)
    return unless organization.is_a?(Hash)

    organization['id'].presence || organization.values.find { |value| value.is_a?(Hash) && value['id'].present? }&.dig('id')
  end

  # The nested agents input posts the contacts as project[contacts_attributes][<index>][id]
  def contact_ids_param
    contacts = params.dig(:project, :contacts_attributes)
    contacts = contacts.to_unsafe_h if contacts.respond_to?(:to_unsafe_h)
    Array(contacts&.values).flat_map { |contact| contact.is_a?(Hash) ? contact['id'] : contact }
                           .map(&:to_s).reject(&:blank?).uniq
  end

  # API errors keyed by attribute, whatever the client call that returned them
  def project_errors(response)
    if response.respond_to?(:status) && response.status.to_i == 409
      return { acronym: { existence: t('projects.error_unique_acronym', acronym: params.dig(:project, :acronym)) } }
    end

    errors = response_errors(response)
    translate_project_errors(errors[:error].is_a?(Hash) ? errors[:error] : errors)
  end

  # The API answers in English as { attribute: { error_key: message } }, show the known keys in the user's language
  def translate_project_errors(errors)
    errors.to_h do |attribute, messages|
      next [attribute, messages] unless messages.is_a?(Hash)

      label = ERROR_LABELS[attribute.to_sym]
      field = label ? t("projects.form.#{label}") : attribute.to_s
      [attribute, messages.to_h { |key, message| [key, t("projects.api_errors.#{key}", field: field, default: message.to_s)] }]
    end
  end

  def project_params
    params.require(:project).permit(:acronym, :name, :description, :homePage, :logo, :grant_number,
                                    :start_date, :end_date, :source, keywords: [], ontologyUsed: [])
  end
end
