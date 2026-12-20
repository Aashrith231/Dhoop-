# Dhoop | Will the school uniform dry by sunset?

It’s Sunday in Delhi. Your only school uniform is in the wash. Sunset is at 5:29 pm. Can you wait until 1 pm to hang it outside?

Dhoop checks outdoor drying in 15-minute steps using fabric, sunlight, humidity, temperature, wind and rain. In our December forecast, hanging the uniform at 1 pm would leave it damp at sunset. Dhoop finds the smallest change that could work. Hang it at 12:30 pm and check the seams around 4:45 pm. You can ask in English or Hinglish, compare a hoodie and simulate a shower. The same app suggests a warmer hour for a bath and a winter film, drink and snack for the evening.

[Try Dhoop on AWS Amplify](https://main.d20bh95ugxhl04.amplifyapp.com). API Gateway sends plans to Lambda. DynamoDB remembers each browser’s tracked load and drying feedback. EventBridge runs a second Lambda every 30 minutes, even when Dhoop is closed. If the forecast turns before hang time, it looks for an alternative drying window. Reopen the same browser for updates.

We deployed with AWS SAM. The Delhi example was recorded locally with DynamoDB Local. A simulated “Still damp” report moved the next 9 am uniform estimate from 1:30 to 1:45 pm after a reload.

The weather came from Open-Meteo. Drying times are estimates that still need field testing. We used OpenAI Codex for code, tests and demo production, and OpenAI image generation for illustrations.
