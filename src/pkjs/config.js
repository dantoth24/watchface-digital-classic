module.exports = [
  {
    "type": "heading",
    "defaultValue": "Pebble Digital Classic"
  },
  {
    "type": "section",
    "items": [
      {
        "type": "heading",
        "defaultValue": "Appearance"
      },
      {
        "type": "toggle",
        "messageKey": "altBackground",
        "label": "Alternate Dial",
        "description": "Use the alternate background design.",
        "defaultValue": false
      }
    ]
  },
  {
    "type": "section",
    "items": [
      {
        "type": "heading",
        "defaultValue": "Power"
      },
      {
        "type": "toggle",
        "messageKey": "powerSave",
        "label": "Power Save",
        "description": "Hides seconds and stops colon blinking. Refreshes once per minute for longer battery life.",
        "defaultValue": false
      }
    ]
  },
  {
    "type": "submit",
    "defaultValue": "Save Settings"
  }
];
