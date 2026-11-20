module ProjectsHelper

  # Sources of funded projects the API can search (e.g. CORDIS), empty if the portal has no connectors
  def project_funding_sources
    @project_funding_sources ||= begin
      sources = JSON.parse(LinkedData::Client::HTTP.get("#{rest_url}/connector/sources", {}, raw: true))
      sources.is_a?(Array) ? sources.map { |source| { id: source['id'], name: source['name'] } } : []
    rescue StandardError
      []
    end
  end
end
