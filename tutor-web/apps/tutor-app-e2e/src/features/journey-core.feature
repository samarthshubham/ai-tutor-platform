@journey @react
Feature: From a lesson draft to adaptive practice
  Scenario: A teacher publishes practice through review and a student learns from feedback
    Given a fresh course for the core journey
    When Tara writes and submits How plants make food
    And Ada publishes the lesson
    Then the lesson is indexed in 14 chunks
    When Tara generates five choice and three written questions
    And Tara approves six questions, edits one and rejects one with a reason
    And Sam starts Photosynthesis practice
    Then Sam's written draft is restored after a reload
    When Sam submits the written answer
    Then the board shows the written grade and rubric without reloading
    And a choice answer is graded immediately
    And Photosynthesis mastery is Developing
    And adaptive practice contains mostly Respiration questions
