cmake_minimum_required(VERSION 3.20)
project(fbtm C)

set(CMAKE_C_STANDARD 17)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
option(FBTM_SANITIZE "Build with AddressSanitizer and UndefinedBehaviorSanitizer" OFF)

add_compile_options(-Wall -Wextra -Wpedantic -Wshadow -Wconversion)
if(FBTM_SANITIZE)
  add_compile_options(-fsanitize=address,undefined -fno-omit-frame-pointer)
  add_link_options(-fsanitize=address,undefined)
endif()

add_library(fbtm STATIC src/world.c src/api.c)
target_include_directories(fbtm PUBLIC include PRIVATE src)
target_link_libraries(fbtm PUBLIC m)

enable_testing()
add_executable(test_world tests/test_world.c)
target_include_directories(test_world PRIVATE src)
target_link_libraries(test_world PRIVATE fbtm)
add_test(NAME world COMMAND test_world)

# Every example must build and finish cleanly with the same library users get.
foreach(name hello square triangle flower spiral tree)
  add_executable(example_${name} examples/${name}.c)
  target_link_libraries(example_${name} PRIVATE fbtm)
  add_test(NAME example_${name} COMMAND example_${name})
  set_tests_properties(example_${name} PROPERTIES
    ENVIRONMENT FBTM_EVENT_FILE=${CMAKE_BINARY_DIR}/example_${name}.jsonl)
endforeach()
