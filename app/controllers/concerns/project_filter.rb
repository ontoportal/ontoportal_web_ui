module ProjectFilter
  extend ActiveSupport::Concern

  PROJECT_SORTS = %w[name acronym start_date end_date ontologies].freeze

  private

  def load_projects
    @projects = (LinkedData::Client::Models::Project.all || []).reject { |project| project.name.nil? }
    @ontologies_hash = (LinkedData::Client::Models::Ontology.all(include_views: true) || []).index_by(&:id)
  end

  # Funder and category facets of the projects page, counted on all the projects
  def load_project_facets
    @funder_options = [[t('projects.filter.not_funded'), 'not_funded']] +
                      project_funders(@projects).map { |funder| [funder.acronym.presence || funder.name, funder_value(funder)] }

    categories = project_categories.map do |category|
      value = category.acronym || category.name
      { 'id' => category.id, 'name' => category.name, 'acronym' => value, 'value' => value, 'displayName' => category.name }
    end
    @categories_filters = [categories, selected_category_values, selected_category_values.size]
    @count_objects = { categories: @projects.flat_map { |project| project_category_ids(project) }.tally }
  end

  def filter_projects(projects)
    projects = projects.select { |project| project_matches_search?(project, params[:search]) } if params[:search].present?
    projects = projects.select { |project| project.projectType == 'FundedProject' } if params[:funded_only] == 'true'
    projects = projects.select { |project| project_active?(project) } if params[:active_only] == 'true'
    projects = projects.select { |project| project_funder_value(project) == params[:funder] } if params[:funder].present?
    if params[:categories].present?
      category_ids = selected_category_ids
      projects = projects.select { |project| project_category_ids(project).intersect?(category_ids) }
    end
    sort_projects(projects, params[:sort_by])
  end

  def projects_sort_options
    PROJECT_SORTS.map { |sort| [t("projects.sort.#{sort}"), sort] }
  end

  def sort_projects(projects, sort_by)
    case sort_by
    when 'acronym' then projects.sort_by { |project| project.acronym.to_s.downcase }
    when 'start_date' then projects.sort_by { |project| project_date(project.start_date) || Date.new(1900) }.reverse
    when 'end_date' then projects.sort_by { |project| project_date(project.end_date) || Date.new(2100) }.reverse
    when 'ontologies' then projects.sort_by { |project| -Array(project.ontologyUsed).size }
    else projects.sort_by { |project| project.name.to_s.downcase }
    end
  end

  def project_matches_search?(project, search)
    query = search.downcase
    [project.name, project.acronym, project.organization&.name, project.organization&.acronym]
      .any? { |text| text.to_s.downcase.include?(query) }
  end

  def project_active?(project)
    end_date = project_date(project.end_date)
    end_date.nil? || end_date >= Date.current
  end

  def project_date(value)
    Date.parse(value.to_s) if value.present?
  rescue Date::Error
    nil
  end

  def project_funders(projects)
    projects.map(&:funder).select { |funder| funder.respond_to?(:name) && funder.name.present? }
            .uniq(&:name).sort_by(&:name)
  end

  def project_funder_value(project)
    return 'not_funded' if project.projectType == 'NonFundedProject'

    funder_value(project.funder) if project.funder.respond_to?(:name) && project.funder.name.present?
  end

  def funder_value(funder)
    funder.name.downcase.gsub(/\s+/, '_')
  end

  def project_categories
    @project_categories ||= LinkedData::Client::Models::Category.all(display_links: false, display_context: false)
  end

  def selected_category_values
    categories = params[:categories]
    categories.is_a?(String) ? categories.split(',').map(&:strip) : Array(categories)
  end

  def selected_category_ids
    ids_by_value = project_categories.to_h { |category| [category.acronym || category.name, category.id] }
    selected_category_values.filter_map { |value| ids_by_value[value] }
  end

  # Categories of the ontologies used by the project
  def project_category_ids(project)
    Array(project.ontologyUsed).flat_map { |id| Array(@ontologies_hash[id]&.hasDomain) }.uniq
  end
end
