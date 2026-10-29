//! Android-only startup work.

use jni::JavaVM;
use jni::objects::JObject;

/// Points the HTTPS certificate verifier at the app's Android context, so TLS uses the system
/// trust store. Must run once before any network request.
///
/// @throws a description of the JNI failure
pub fn init_tls() -> Result<(), String> {
    let android = ndk_context::android_context();
    // SAFETY: Tauri initializes ndk-context with the process's JavaVM and a global reference to
    // the application context before any app code runs, and both live for the whole process.
    let vm = unsafe { JavaVM::from_raw(android.vm().cast()) };
    vm.attach_current_thread(|env| -> Result<(), jni::errors::Error> {
        // SAFETY: the context is a valid global reference for the process lifetime (see above).
        let context = unsafe { JObject::from_raw(env, android.context().cast()) };
        rustls_platform_verifier::android::init_with_env(env, context)
    })
    .map_err(|e| format!("TLS verifier setup failed: {e}"))
}
