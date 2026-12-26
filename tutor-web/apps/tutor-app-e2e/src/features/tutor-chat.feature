@ui @smoke @area-chat @react
Feature: Tutor chat

  Scenario: A student gets a sourced reply and can reload their conversation
    Given I am signed in as "student1"
    When I start a Tutor chat conversation for Science
    And I ask the tutor to search my lessons
    Then the reply contains a link to the lesson on photosynthesis
    And the conversation history survives a reload
    And I can delete the conversation after confirming

  Scenario: An invalid tutor reply offers a retry without saving a partial exchange
    Given I am signed in as "student1"
    When I start a Tutor chat conversation for Science
    And I request an invalid tutor reply
    Then the tutor offers to retry without displaying internal text
    And the failed exchange is absent after reloading
