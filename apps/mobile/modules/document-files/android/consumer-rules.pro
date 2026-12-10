# Kept in the app's minified release build. PdfiumAndroid ships no rules of its own, and its native library binds these classes
# and their members by name (RegisterNatives in JNI_OnLoad, exceptions and callbacks it creates and calls).
-keep class io.legere.pdfiumandroid.core.jni.** { *; }
-keep class io.legere.pdfiumandroid.core.util.PdfiumNativeSourceBridge { *; }
-keep class io.legere.pdfiumandroid.api.PdfPasswordException { *; }
-keep class io.legere.pdfiumandroid.api.PdfWriteCallback { *; }
