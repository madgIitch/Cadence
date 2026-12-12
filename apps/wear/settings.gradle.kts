pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "cadence-wear"

// El módulo de la app vive en app/, pero se expone como :wear para `:wear:assembleDebug`.
include(":wear")
project(":wear").projectDir = file("app")
