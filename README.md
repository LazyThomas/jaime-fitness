# Bloom

A calm calorie, macro and fitness tracker built as a phone web app (PWA) for Jaime.

- Food search (USDA FoodData Central + Open Food Facts), barcode scanning, quick add, custom foods, saved meals, copy from earlier days
- Calorie goal from age, height, weight and activity (Mifflin-St Jeor) with lose / maintain / gain modes and macro targets, or your own calories and macro grams
- Water, cardio with calories burned, steps, exercise calories added back
- Weight log with smoothed trend chart, streaks and milestones
- Meal plan + grocery list, intermittent fasting timer, calendar reminders
- Light / dark mode; motion uses short transform/opacity transitions and respects reduced motion

Data is stored on the device (localStorage) for now.

```sh
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```
