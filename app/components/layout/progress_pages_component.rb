# frozen_string_literal: true

class Layout::ProgressPagesComponent < ViewComponent::Base

  renders_many :pages

  # confirm_modal: selector of a modal opened by the finish button instead of submitting the form
  def initialize(pages_title: [], confirm_modal: nil)
    super()
    @pages_title = pages_title
    @confirm_modal = confirm_modal
  end

  def finish_button_options
    @confirm_modal ? { state: 'regular' } : { type: 'submit' }
  end
end
