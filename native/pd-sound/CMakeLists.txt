# artlux-sound: a program of its own that plays the Pure Data patches of ArtLux Interactive. libpd makes the sound, the core of our
# JUCE engine (native/audio-engine/src/core.h, read only) places and plays it. Built by scripts/build-pd-sound.cjs.
cmake_minimum_required(VERSION 3.23)
cmake_policy(SET CMP0091 NEW)
project(artlux_sound C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
include(FetchContent)

# The versions of JUCE and libspatialaudio are those of native/audio-engine/CMakeLists.txt.
FetchContent_Declare(JUCE GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 8.0.14 GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(JUCE)

# Pure Data 0.56-5 in it. Several patches side by side need PD_MULTI. On Windows it asks for pthreads: shim/pthread.h is enough.
if(WIN32)
  set(PTHREADS_LIB kernel32 CACHE STRING "" FORCE)
  set(PTHREADS_INCLUDE_DIR ${CMAKE_SOURCE_DIR}/shim CACHE STRING "" FORCE)
endif()
set(PD_MULTI ON CACHE BOOL "" FORCE)
set(LIBPD_SHARED OFF CACHE BOOL "" FORCE)
FetchContent_Declare(libpd GIT_REPOSITORY https://github.com/libpd/libpd.git GIT_TAG 0.16.1 GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(libpd)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(HAVE_MIT_HRTF ON CACHE BOOL "" FORCE)
FetchContent_Declare(spatialaudio GIT_REPOSITORY https://github.com/videolabs/libspatialaudio.git GIT_TAG 0.4.0 GIT_SHALLOW TRUE)
FetchContent_GetProperties(spatialaudio)
if(NOT spatialaudio_POPULATED)
  FetchContent_Populate(spatialaudio)
  # Its tests need a newer CMake, as in native/audio-engine.
  if(NOT FETCHCONTENT_SOURCE_DIR_SPATIALAUDIO)
    file(WRITE ${spatialaudio_SOURCE_DIR}/tests/CMakeLists.txt "# Emptied by ArtLux.\n")
  endif()
  add_subdirectory(${spatialaudio_SOURCE_DIR} ${spatialaudio_BINARY_DIR} EXCLUDE_FROM_ALL)
endif()

add_executable(artlux-sound src/main.cpp)
target_include_directories(artlux-sound PRIVATE ../audio-engine/src ${spatialaudio_SOURCE_DIR}/include ${spatialaudio_BINARY_DIR})
if(WIN32)
  target_include_directories(artlux-sound PRIVATE shim)
  target_link_libraries(artlux-sound PRIVATE ws2_32 winmm)
endif()
target_compile_definitions(artlux-sound PRIVATE JUCE_USE_CURL=0 JUCE_WEB_BROWSER=0 JUCE_USE_FLAC=1 JUCE_USE_OGGVORBIS=1 JUCE_MODAL_LOOPS_PERMITTED=0 JUCE_DISPLAY_SPLASH_SCREEN=0 DONT_SET_USING_JUCE_NAMESPACE=1 JUCE_ASIO=0)
target_link_libraries(artlux-sound PRIVATE libpd_static spatialaudio juce::juce_audio_devices juce::juce_audio_formats juce::juce_audio_basics juce::juce_dsp juce::juce_core juce::juce_events juce::juce_recommended_config_flags)
