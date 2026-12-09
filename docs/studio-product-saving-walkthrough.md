# Studio designs and custom measurements

## Save a design and build a product

1. Open **Brand Workspace → Design Studio**. Start a mockup from a prompt, a library base, or an uploaded image. Place and position a graphic on the mockup.
2. Use **Save version** in the image tools. The account version contains the finished image, original base, editable artwork, layer transforms, and visibility. A later layout change can be saved as its own version.
3. Open **History** to select the design and reopen one of its versions. **Library → Saved designs** opens the latest version of each design. Designs previously held only in browser storage can be saved to the account from the original browser.
4. Choose **Tech Pack → Create draft** to save the current version and create its Product Builder draft. Repeating the handoff for the same version returns the same draft. An existing product can also use **Mockups → Choose a saved mockup**. Its **Open source version in Design Studio** link opens the exact Studio version.
5. **Products → My products → Archive draft** removes a draft from the list while retaining its design history and stored attachments.

## Attach a custom size chart

1. Open a product, save its mockups, and choose **Measurements → Add measurements → Create a custom fit**. Matching catalog fits appear first when a product category or style match is available.
2. Enter a fit name and upload a PNG, JPEG, or WebP image up to 4 MB. The original image stays attached to the fit and can be opened again after saving.
3. Enter measurements manually or choose **Read measurements** to draft an editable table. Blank or unreadable cells stay empty. Review the rows and units against the image and confirm before saving a suggested table.

## Verification

- The frontend production build passed.
- Isolated Chromium tests used the actual application routes with fixture storage. The tests verified the visible artwork in the product image, editable artwork in a fresh browser session, duplicate handoff, account access restrictions, chart confirmation, read-only access checks for another account, reload, and draft archiving.
- The local backend connected to MongoDB on port 5002. The browser test used isolated fixture records.
- The configured Gemini key returned `API_KEY_INVALID` on a synthetic chart. Automatic reading passed with a test response. The chart upload and manual table are available with the current configuration.
