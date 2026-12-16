# frozen_string_literal: true

require 'test_helper'

class ProjectsControllerTest < ActionDispatch::IntegrationTest
  test 'should list the projects' do
    get projects_path
    assert_response :success
  end

  test 'should filter the projects' do
    get projects_filter_projects_path(search: 'project', sort_by: 'acronym')
    assert_response :success
  end

  test 'should go back to the projects list for an unknown project' do
    get project_path('UNKNOWN_PROJECT')
    assert_redirected_to projects_path
  end

  test 'should ask to log in before creating a project' do
    get new_project_path
    assert_redirected_to "/login?redirect=#{CGI.escape(new_project_path)}"
  end

  test 'should hide the projects when the feature is disabled' do
    Flipper.disable('Projects')
    get projects_path
    assert_redirected_to root_path
  ensure
    Flipper.enable('Projects')
  end
end
