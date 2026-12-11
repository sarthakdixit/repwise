/**
 * The privacy policy text. This one file feeds the in-app Privacy screen AND the hostable copies
 * (docs/privacy-policy.md and .html, built by `npm run privacy`), so the two can never disagree.
 * Google Play requires the policy at your Play listing to match the one shown in the app.
 *
 * It has no imports on purpose, so the build script can read it directly.
 */

/** Fill these in before publishing: the policy must name who is responsible and how to reach them. */
export const DEVELOPER_NAME = '[Your name or company]';
export const CONTACT_EMAIL = '[your contact email]';

export const POLICY_TITLE = 'Repwise Privacy Policy';
export const POLICY_UPDATED = '11 December 2026';

export type PolicySection = {
  title: string;
  /** Paragraphs. A line starting with "• " is shown as a bullet point. */
  body: string[];
};

export const POLICY_SECTIONS: PolicySection[] = [
  {
    title: 'The short version',
    body: [
      'Repwise keeps your workout data on your phone. There are no accounts, no ads, and we do not sell your data. We do not run a server that receives your workouts or health data.',
    ],
  },
  {
    title: 'What the app stores on your phone',
    body: [
      '• Your routines and the workouts in them',
      '• Your workout history: the sets, reps and weights you record, and how long each session took',
      '• Your calendar plans',
      '• Your body weight entries, height, and your settings and goals',
      'This stays on your phone. It is removed when you uninstall the app or clear its data. You can also remove your workout history from the User tab at any time.',
    ],
  },
  {
    title: 'Health Connect (Android)',
    body: [
      'If you choose to allow it, Repwise reads three kinds of data from Google Health Connect:',
      '• Steps',
      '• Active calories burned',
      '• Total calories burned',
      'We use them only to show you your steps and calories for today inside the app. They are not saved by Repwise, not shared with anyone, not sold, not used for advertising, and not used to decide anything about you such as insurance or credit. Repwise never writes to Health Connect.',
      'You can stop access at any time in Health Connect settings.',
      "Repwise's use and transfer of information received from Health Connect adheres to the Google Play User Data Policy, including the Limited Use requirements.",
    ],
  },
  {
    title: 'Notifications',
    body: [
      'Workout reminders and "rest over" alerts are created on your phone and shown by your phone. They do not go through any server of ours. You choose whether to allow notifications and can turn reminders off in the User tab.',
    ],
  },
  {
    title: 'Workout photos',
    body: [
      'Photos of exercises come from an open collection (free-exercise-db, released into the public domain). Photos for common workouts are included in the app. Others are downloaded when needed from a public content delivery network (jsDelivr). As with any web request, that network can see your IP address and basic device details when your phone downloads a photo. We send it nothing else about you. Downloaded photos are kept on your phone so they are not requested again.',
    ],
  },
  {
    title: 'Crash reports',
    body: [
      'Some versions of Repwise send crash reports so we can fix bugs, using a service called Sentry. A report contains the error message and technical trace, the app version, and your phone model and Android or iOS version. The app does not attach your name, email, workouts, health data, screenshots or IP address to it. Versions without crash reporting send nothing.',
    ],
  },
  {
    title: 'Backups you create',
    body: [
      'The Export data button saves a file containing your data wherever you choose, such as your files or an app you share it to. That file is under your control. Import data reads only the file you pick.',
    ],
  },
  {
    title: 'Your choices',
    body: [
      '• Turn off Health Connect access in Health Connect settings',
      '• Turn off reminders in the User tab, or notifications in your phone settings',
      '• Export your data from the User tab',
      '• Delete your workout history from the User tab, or everything by uninstalling the app',
    ],
  },
  {
    title: 'Children',
    body: ['Repwise is not directed at children under 13, and we do not knowingly collect information from them.'],
  },
  {
    title: 'Not medical advice',
    body: [
      'Repwise is for general fitness tracking. BMI, calorie and step figures are estimates and are not medical advice. Talk to a health professional before starting a new exercise programme.',
    ],
  },
  {
    title: 'Changes to this policy',
    body: ['If this policy changes, the new version will be shown in the app and the date at the top will be updated.'],
  },
  {
    title: 'Contact',
    body: [`${DEVELOPER_NAME} is responsible for Repwise. Questions about privacy: ${CONTACT_EMAIL}`],
  },
];
