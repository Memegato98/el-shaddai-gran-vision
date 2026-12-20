cmake_minimum_required(VERSION 3.28...3.30)

find_package(Qt6 REQUIRED COMPONENTS Widgets Network)
find_package(nlohmann_json REQUIRED)

add_library(el-shaddai-studio MODULE)
add_library(OBS::el-shaddai-studio ALIAS el-shaddai-studio)

target_sources(
  el-shaddai-studio
  PRIVATE
    el-shaddai-plugin.cpp
    el-shaddai-dock.hpp
    el-shaddai-dock.cpp
    el-shaddai-lan-server.hpp
    el-shaddai-lan-server.cpp
)

target_link_libraries(
  el-shaddai-studio
  PRIVATE
    OBS::frontend-api
    OBS::libobs
    Qt6::Widgets
    Qt6::Network
    nlohmann_json::nlohmann_json
    $<$<PLATFORM_ID:Windows>:Crypt32>
    $<$<PLATFORM_ID:Windows>:Advapi32>
)

set_target_properties_obs(
  el-shaddai-studio
  PROPERTIES FOLDER plugins/el-shaddai-studio
             PREFIX ""
             AUTOMOC ON
)

add_custom_command(
  TARGET el-shaddai-studio
  POST_BUILD
  COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:el-shaddai-studio>/../../data/obs-plugins/el-shaddai-studio"
  COMMAND ${CMAKE_COMMAND} -E copy_if_different
    "${CMAKE_CURRENT_SOURCE_DIR}/data/el-shaddai-data.json"
    "$<TARGET_FILE_DIR:el-shaddai-studio>/../../data/obs-plugins/el-shaddai-studio/el-shaddai-data.json"
  COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:obs-studio>/tls"
  COMMAND ${CMAKE_COMMAND} -E copy_if_different
    "${Qt6_DIR}/../../../plugins/tls/qschannelbackend.dll"
    "${Qt6_DIR}/../../../plugins/tls/qcertonlybackend.dll"
    "$<TARGET_FILE_DIR:obs-studio>/tls"
)
