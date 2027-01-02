Pod::Spec.new do |s|
  s.name           = 'DataUse'
  s.version        = '1.0.0'
  s.summary        = 'Whether the network the device uses now costs the student data.'
  s.description    = s.summary
  s.license        = 'AGPL-3.0-only'
  s.author         = 'Philip Walter'
  s.homepage       = 'https://github.com/pdotwalt'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Network'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
