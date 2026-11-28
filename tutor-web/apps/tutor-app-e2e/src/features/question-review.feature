@ui @smoke
Feature: Generate and review questions
  Scenario: Teacher reviews questions from the current generation job
    Given I am signed in as "teacher1"
    And I open "/questions/generate"
    When I ask for two questions about the published photosynthesis lesson
    Then I see two draft questions from the job
    When I approve one draft and reject the other
    Then the generated questions show the recorded review decisions

  Scenario: Tutor reads questions without review controls
    Given I am signed in as "tutor1"
    And I open "/questions"
    Then I can read the question bank without review controls
