/* Lecteur de codes EAN et UPC, réduit à partir de @zxing/library 0.21.3 (licence Apache 2.0).
   Construction, dans un dossier de travail hors du dépôt :
     npm i esbuild@0.25.0 @zxing/library@0.21.3
     npx esbuild lecteur-ean.js --bundle --minify --format=iife --global-name=LecteurEAN --target=es2019 --outfile=lecteur.min.js */
import MultiFormatUPCEANReader from '@zxing/library/esm/core/oned/MultiFormatUPCEANReader';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType';
import BarcodeFormat from '@zxing/library/esm/core/BarcodeFormat';
const h = new Map([[DecodeHintType.TRY_HARDER, true],[DecodeHintType.POSSIBLE_FORMATS,[BarcodeFormat.EAN_13,BarcodeFormat.EAN_8,BarcodeFormat.UPC_A]]]);
const lecteur = new MultiFormatUPCEANReader(h);
export function lire(gris, l, H) {
  const src = new RGBLuminanceSource(gris, l, H);
  for (const B of [HybridBinarizer, GlobalHistogramBinarizer]) {
    try { return lecteur.decode(new BinaryBitmap(new B(src)), h).getText(); } catch (e) { /* rien lu */ }
  }
  return null;
}
