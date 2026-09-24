// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    init_x11_threads();

    luma_lib::run()
}

#[cfg(target_os = "linux")]
fn init_x11_threads() {
    #[link(name = "X11")]
    extern "C" {
        fn XInitThreads() -> std::os::raw::c_int;
    }

    // Initialize before GTK/Tauri opens a display or starts any worker threads.
    // Otherwise repeated pill-window changes can abort in Xlib's event queue.
    // SAFETY: XInitThreads takes no arguments and runs before any other Xlib use.
    let initialized = unsafe { XInitThreads() };
    assert_ne!(initialized, 0, "Failed to initialize X11 thread support");
}
