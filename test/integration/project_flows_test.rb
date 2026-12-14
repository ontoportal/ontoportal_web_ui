# frozen_string_literal: true

require 'test_helper'
require_relative '../helpers/application_test_helpers'

class ProjectFlowsTest < ActionDispatch::IntegrationTest
  include ApplicationTestHelpers::Users

  ACRONYM = 'ITESTPROJECT'

  setup do
    WebMock.disable!
    reset_api_client_session
    @user = fixtures(:users)[:john]
    skip 'the API does not have the current project model' unless current_project_model?
    create_user(@user)
    delete_project
    post login_index_url, params: { user: { username: @user.username, password: @user.password } }
    @ontology = LinkedData::Client::Models::Ontology.all(include: 'acronym').first
  end

  teardown do
    delete_project
    reset_api_client_session
    delete_user(@user)
    WebMock.enable!
  end

  test 'should create a non funded project' do
    skip 'no ontology to link the project to' unless @ontology

    post projects_path, params: { project: project_params(acronym: ACRONYM) }

    assert_redirected_to project_path(ACRONYM)
    follow_redirect!
    assert_response :success
    assert_select '.project-details-name-bar', text: /Integration test project/
  end

  test 'should show the API errors on the form in the user language' do
    skip 'no ontology to link the project to' unless @ontology

    cookies[:locale] = 'fr'
    post projects_path, params: { project: project_params(acronym: ACRONYM.downcase) }

    assert_response :success
    assert_select '.alert-danger li', text: "L'acronyme doit être entièrement en majuscules"
    assert_nil find_project(ACRONYM.downcase)
  end

  private

  # The CI runs AgroPortal's API, whose project model predates projectType and the connectors
  def current_project_model?
    sources = LinkedData::Client::HTTP.get("#{LinkedData::Client.settings.rest_url}/connector/sources", {}, raw: true)
    JSON.parse(sources).is_a?(Array)
  rescue StandardError
    false
  end

  # The API client sends the key of the user logged in by the last request (Thread.current[:session]),
  # which fails once that user is deleted
  def reset_api_client_session
    Thread.current[:session] = nil
  end

  def project_params(acronym:)
    {
      project_type: 'not_funded', acronym: acronym, name: 'Integration test project',
      description: 'Created by the project flows test', homePage: 'https://example.org',
      keywords: ['testing'], ontologyUsed: [@ontology.acronym]
    }
  end

  def find_project(acronym)
    LinkedData::Client::Models::Project.find_by_acronym(acronym).first
  end

  def delete_project
    find_project(ACRONYM)&.delete
  end
end
