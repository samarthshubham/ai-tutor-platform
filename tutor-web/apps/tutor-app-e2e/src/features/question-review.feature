@ui @smoke @area-questions @react
Feature: Generate and review questions
  @question-generation
  Scenario: Teacher reviews questions from the current generation job
    Given an indexed lesson on plant cells is ready for question generation
    And I am signed in as "teacher1"
    When I ask for two questions from the indexed lesson
    Then I see two draft questions from the job
    When I approve one draft and reject the other
    Then the generated questions show the recorded review decisions

  Scenario: Tutor reads questions without review controls
    Given I am signed in as "tutor1"
    And I open "/questions"
    Then I can read the question bank without review controls
