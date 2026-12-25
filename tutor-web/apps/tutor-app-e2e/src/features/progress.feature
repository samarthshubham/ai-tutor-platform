@ui @smoke @area-progress @react
Feature: Practice progress

  Scenario: A parent sees only their own child
    Given I am signed in as "parent1"
    When I open the linked students page
    Then only Sam appears on the parent page
    When I open Sam's progress
    Then I see Sam's topic mastery and score trend

  Scenario: A tutor assigns approved practice
    Given I am signed in as "tutor1"
    When I open the linked students page
    Then Sam and Sara appear on the tutor page
    When I open Sam's progress
    And I assign an approved question with the title "Review energy transfer"
    Then the assignment appears in the student's practice list

  @adaptive-progress
  Scenario: A student follows a weak topic and starts adaptive practice
    Given I am signed in as "student1"
    When I open my progress page
    Then I see Sam's topic mastery and score trend
    When I practise a weak topic
    Then a session opens on that topic
    When I ask the tutor to choose adaptive questions
    Then generated questions are labelled on the writing board

  Scenario: A teacher opens a student from class progress
    Given I am signed in as "teacher1"
    When I open Science class progress
    Then I see the class mastery and sortable students
    When I open Sam's progress
    Then I see Sam's topic mastery and score trend
