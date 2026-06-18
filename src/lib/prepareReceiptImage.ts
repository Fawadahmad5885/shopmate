import * as ImageManipulator from "expo-image-manipulator";

const MAX_WIDTH = 1200;
const COMPRESS = 0.8;

/**
 * Shrink receipt photos before upload so OCR and upload complete sooner.
 */
export async function prepareReceiptImageForUpload(
  localUri: string
): Promise<string> {
  const { uri } = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: MAX_WIDTH } }],
    { compress: COMPRESS, format: ImageManipulator.SaveFormat.JPEG }
  );
  return uri;
}
