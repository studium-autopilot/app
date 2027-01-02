Pod::Spec.new do |s|
  s.name           = 'MailSocket'
  s.version        = '1.0.0'
  s.summary        = 'TLS connections to the University of Tübingen mail servers (IMAP 993, SMTP 587 with STARTTLS) for the Postfach of Studium Autopilot; no other host.'
  s.description    = s.summary
  s.license        = 'AGPL-3.0-only'
  s.author         = 'Philip Walter'
  s.homepage       = 'https://github.com/pdotwalt'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
