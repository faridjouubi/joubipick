package com.joubipick.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "JoubiPickFolder")
public class JoubiPickFolderPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handleFolderPicked");
    }

    @ActivityCallback
    private void handleFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            cancelled.put("files", new JSArray());
            call.resolve(cancelled);
            return;
        }

        Uri treeUri = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(
                treeUri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            );
        } catch (Exception ignored) {
            // Algunos proveedores SAF no permiten permiso persistente
        }

        executor.execute(() -> readFolderImages(call, treeUri));
    }

    private void readFolderImages(PluginCall call, Uri treeUri) {
        ContentResolver resolver = getContext().getContentResolver();
        String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
        String folderName = extractFolderDisplayName(resolver, treeUri, treeDocId);
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId);

        JSArray filesArray = new JSArray();
        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        };

        try (Cursor cursor = resolver.query(childrenUri, projection, null, null, null)) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    String docId = cursor.getString(0);
                    String displayName = cursor.getString(1);
                    String mimeType = cursor.getString(2);
                    long size = cursor.isNull(3) ? 0L : cursor.getLong(3);

                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mimeType)) {
                        continue; // Únicamente los AD directos de la carpeta seleccionada
                    }
                    if (!isSupportedImage(displayName, mimeType)) {
                        continue;
                    }

                    Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                    String base64 = readUriAsBase64(resolver, docUri);
                    if (base64 == null) continue;

                    JSObject fileObj = new JSObject();
                    fileObj.put("name", displayName != null ? displayName : ("uf_" + System.currentTimeMillis() + ".jpg"));
                    fileObj.put("mimeType", mimeType != null ? mimeType : "image/jpeg");
                    fileObj.put("size", size);
                    fileObj.put("base64", base64);
                    filesArray.put(fileObj);
                }
            }

            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("folderName", folderName);
            ret.put("treeUri", treeUri.toString());
            ret.put("files", filesArray);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Error leyendo archivos de la carpeta seleccionada: " + ex.getMessage(), ex);
        }
    }

    private String extractFolderDisplayName(ContentResolver resolver, Uri treeUri, String treeDocId) {
        try {
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);
            try (Cursor c = resolver.query(docUri, new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String name = c.getString(0);
                    if (name != null && !name.isEmpty()) return name;
                }
            }
        } catch (Exception ignored) {
        }
        if (treeDocId != null && treeDocId.contains("/")) {
            return treeDocId.substring(treeDocId.lastIndexOf('/') + 1);
        }
        return "Galeria JoubiPick";
    }

    private boolean isSupportedImage(String name, String mime) {
        if (mime != null && mime.toLowerCase(Locale.ROOT).startsWith("image/")) {
            return true;
        }
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png")
            || lower.endsWith(".webp") || lower.endsWith(".gif") || lower.endsWith(".bmp")
            || lower.endsWith(".heic");
    }

    private String readUriAsBase64(ContentResolver resolver, Uri uri) {
        try (InputStream is = resolver.openInputStream(uri);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (is == null) return null;
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception ex) {
            return null;
        }
    }

    @PluginMethod
    public void scanMediaFile(PluginCall call) {
        String relPath = call.getString("relativePath", "");
        if (relPath == null || relPath.trim().isEmpty()) {
            call.resolve(new JSObject().put("scanned", false));
            return;
        }
        File target = new File(Environment.getExternalStorageDirectory(), relPath);
        MediaScannerConnection.scanFile(
            getContext(),
            new String[] { target.getAbsolutePath() },
            null,
            (path, uri) -> {
                JSObject res = new JSObject();
                res.put("scanned", true);
                res.put("path", path);
                call.resolve(res);
            }
        );
    }
}
