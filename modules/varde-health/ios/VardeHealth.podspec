Pod::Spec.new do |s|
  s.name           = 'VardeHealth'
  s.version        = '0.1.0'
  s.summary        = 'Saves finished workouts to Apple Health'
  s.description    = 'Saves finished workouts to Apple Health'
  s.license        = 'UNLICENSED'
  s.author         = 'CIE AS'
  s.homepage       = 'https://cieas.no/varde/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'HealthKit'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
