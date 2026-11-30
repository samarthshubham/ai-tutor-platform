Feature: Grade 8 demo school

  @prepare
  Scenario: Prepare the Grade 8 classroom
    Given the nine demo users have signed in
    And the demo parents and tutor are linked to their students
    And the two teachers have their courses, topics and enrolled students
    When the teachers and administrator prepare the five lessons
    And the teachers prepare the twenty questions
    And the students prepare their graded practice and saved draft
    And Uma assigns Sam three Respiration questions
    Then the seed prints the demo school counts

  @verify-demo
  Scenario: Verify the seeded roster and its visibility
    Then the persisted demo course and lesson counts match the roster
    And student3 sees only Grade 8 Science
    And parent1 and tutor1 see their linked students
    And Sam has two graded science sessions and Sara has a saved written draft
    And Sam has Uma’s three-question Respiration assignment
