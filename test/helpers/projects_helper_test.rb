require 'test_helper'

class ProjectsHelperTest < ActionView::TestCase
  include ApplicationHelper
  include ProjectsHelper

  test 'lists the funding sources searchable through the API' do
    stub_request(:get, %r{/connector/sources})
      .to_return(status: 200, body: [{ id: 'CORDIS', name: 'European Union' }].to_json, headers: { 'Content-Type' => 'application/json' })

    assert_equal [{ id: 'CORDIS', name: 'European Union' }], project_funding_sources
  end

  test 'has no funding source when the API has no connectors' do
    stub_request(:get, %r{/connector/sources})
      .to_return(status: 404, body: { errors: ['Not found'], status: 404 }.to_json, headers: { 'Content-Type' => 'application/json' })

    assert_equal [], project_funding_sources
  end
end
