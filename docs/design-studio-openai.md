# OpenAI Sunburst in Design Studio

## Configure the backend

Add these variables to the local backend `.env` or the backend service’s environment on Railway.

```dotenv
MOCKUP_IMAGE_PROVIDER=openai
MOCKUP_OPENAI_MODEL=gpt-image-2.6-sunburst
OPENAI_API_KEY=
```

Put the OpenAI project API key in `backend/.env` and restart the backend. `MOCKUP_OPENAI_API_KEY` can supply a separate Studio key and takes precedence. The tracked `backend/.env.example` contains the variable names with a blank key.

Use `MOCKUP_IMAGE_PROVIDER=azure-flux` to select the existing Azure FLUX integration, or `gemini` for the existing Gemini image integration. When the provider setting is empty, a configured OpenAI key selects OpenAI first.

## Use Sunburst

1. Open **Brand Workspace → Design Studio → Render settings**. The model, size and orientation, quality, complexity, and number of images are shown together. Use **Advanced** for the output format, background, moderation, and partial previews.
2. Generate from a prompt or add an image reference. To edit a design, open it in the Studio and describe the change. The brush and line tools send a transparent markup overlay to guide the edit.
3. Use **PNG** or **WebP** for a transparent background. You can request up to three final images and zero to three partial previews per image. Partial previews may arrive while a render is running, depending on when the provider finishes.
4. Download a finished Sunburst image in its requested raster format. Images above the account storage limit stay on this device at their full resolution and can still be downloaded.

Custom dimensions use multiples of 16, an aspect ratio within 3:1, and a maximum edge of 3840 pixels. The supported area is 655,360 to 8,294,400 pixels. The 4K preset uses 3840 × 2160.

## Verification

The frontend build passed. An isolated Chromium test confirmed the generation request, the edit upload with matching PNG markup, live partial previews, and the WebP download. The local backend reported Sunburst as its selected model. A live OpenAI render requires a project key in the backend environment.

[OpenAI Sunburst model](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) · [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
