Pod::Spec.new do |s|
  s.name           = 'DocumentFiles'
  s.version        = '1.0.0'
  s.summary        = 'Files in the student folder (device or iCloud Drive), page text of PDFs (PDFKit), backup exclusion, the device marker, a share sheet for several files, and the sync files in the iCloud container, for Studium Autopilot.'
  s.description    = s.summary
  s.license        = 'AGPL-3.0-only'
  s.author         = 'Philip Walter'
  s.homepage       = 'https://github.com/pdotwalt'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
