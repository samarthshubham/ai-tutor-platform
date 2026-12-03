@journey
Feature: From tutor chat to family and operator follow-up
  Scenario: A student gets a hint, and staff and family follow up on practice
    Given a fresh course for the support journey with an indexed lesson
    When Sam asks why leaves are green
    Then the tutor's streamed reply cites the lesson
    When Sam asks for the answer to an open writing question
    Then the tutor gives a hint without disclosing the answer
    When Sam completes the written practice
    And Uma raises the grade with a comment and assigns follow-up practice
    Then Pat sees Sam's progress and the graded session notification
    And Mailpit has Pat's email linking to the results
    And Ada sees chat and grading usage in the admin app and Grafana
