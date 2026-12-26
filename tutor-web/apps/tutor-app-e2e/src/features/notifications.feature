@ui @smoke @area-notifications @react
Feature: Notifications

  Scenario: A student opens a new assignment from the notification menu
    Given Sam has no unread notifications
    And I am signed in as "tutor1"
    When I open the linked students page
    And I open Sam's progress
    And I assign an approved question with the title "Review reflection and refraction"
    And I open Sam's notification menu
    Then the new assignment opens from the menu and the unread count clears

  @parent-preferences
  Scenario: A parent saves notification preferences
    Given I am signed in as "parent1"
    And the parent has default notification preferences
    When I open "/notifications"
    And I switch off notification email and mute practice grades
    Then the notification preferences survive a reload
