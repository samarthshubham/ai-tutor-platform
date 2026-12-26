@ui @smoke @area-practice @react
Feature: Practice and grading
  Scenario: A student keeps a saved draft and a tutor can override its grade
    Given I am signed in as "student1"
    When I start a Photosynthesis practice session
    And I open a written practice question
    Then the writing board hides the answer key and announces saved work
    When I write "Gas enters the leaf through stomata."
    Then my draft is saved and restored after a reload
    When I submit the practice answer
    Then the written grade and feedback appear without reloading
    When I answer a multiple choice question
    Then the board immediately tells me whether the choice was correct
    When the tutor overrides the written grade
    Then the student sees the tutor's name and updated score

  Scenario: A student can retry a failed save and receive grades while the stream is unavailable
    Given I am signed in as "student1"
    When I start a Photosynthesis practice session
    And I open a written practice question
    And draft saving is unavailable
    And I write "Light provides energy for sugar production."
    Then I keep my answer and get a warning before leaving
    When I retry the draft save after the connection returns
    And I submit the practice answer with the grade stream unavailable
    Then the written grade and feedback appear without reloading
