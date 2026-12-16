# frozen_string_literal: true

require 'test_helper'

class ProjectUpdaterTest < ActiveSupport::TestCase
  class ProjectForm
    include AbstractController::Translation
    include ProjectUpdater
    public :translate_project_errors
  end

  test 'should show the API errors in the user language' do
    errors = {
      acronym: { capital_letters: '`acronym` must be all capital letters' },
      name: { existence: '`name` is required' },
      homePage: { http_url: '`homePage` must be an http or https URL' },
      other: { unknown_rule: 'kept as the API wrote it' },
      error: 'not a hash'
    }

    I18n.with_locale(:fr) do
      translated = ProjectForm.new.translate_project_errors(errors)

      assert_equal "L'acronyme doit être entièrement en majuscules", translated[:acronym][:capital_letters]
      assert_equal 'Titre est requis', translated[:name][:existence]
      assert_equal 'Homepage doit être une URL http ou https', translated[:homePage][:http_url]
      assert_equal 'kept as the API wrote it', translated[:other][:unknown_rule]
      assert_equal 'not a hash', translated[:error]
    end
  end
end
