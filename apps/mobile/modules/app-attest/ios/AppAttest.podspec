Pod::Spec.new do |s|
  s.name           = 'AppAttest'
  s.version        = '1.0.0'
  s.summary        = 'App Attest (DeviceCheck) for linking Studium Autopilot to its AI connector: a new key, attested over the server challenge; no assertions.'
  s.description    = s.summary
  s.license        = 'AGPL-3.0-only'
  s.author         = 'Philip Walter'
  s.homepage       = 'https://github.com/pdotwalt'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'DeviceCheck'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
