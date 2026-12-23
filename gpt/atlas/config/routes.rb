Rails.application.routes.draw do
  get "/up" => "rails/health#show"
  get "/ready" => "shell#ready"
  scope "/api/v1" do
    get "/access" => "governance#access"
    post "/access/:id" => "governance#grant"
    get "/schema-revisions" => "governance#history"
    post "/schema-revisions/preview" => "governance#preview"
    post "/schema-revisions" => "governance#publish"
    post "/session" => "sessions#create"
    delete "/session" => "sessions#destroy"
    get "/me" => "sessions#show"
    post "/workspace-switches" => "sessions#switch"
    get "/catalog" => "records#catalog"
    get "/objects" => "records#index"
    post "/objects/:id/facts" => "records#correct"
    get "/objects/:id" => "records#show"
    post "/imports/preview" => "records#preview"
    post "/imports" => "records#import"
    get "/fixture" => "records#fixture"
    post "/collections" => "records#save_filter"
    post "/artifacts" => "records#publish"
    get "/artifacts/:id" => "records#report"
    get "/audit-events" => "records#audit"
  end
  root "shell#index"
  get "*path" => "shell#index", constraints: ->(req) { req.format.html? && !req.path.start_with?("/api/") }
end
