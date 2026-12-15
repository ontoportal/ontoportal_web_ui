class ExternalLinkComponent < ViewComponent::Base
  def initialize(url:, text: nil)
    super()
    @url = url
    @text = text || url
  end

  attr_reader :url, :text

  # only web links are clickable, a javascript: URL would be executed on click
  def web_link?
    helpers.link?(url.to_s)
  end
end