//! The device behind cpal's synthetic `default_input` device.
//!
//! cpal's PipeWire host lists three placeholders (`input_default`,
//! `sink_default`, `output_default`) that follow WirePlumber's defaults
//! instead of naming hardware. The node they resolve to lives in PipeWire's
//! `default` metadata, under `default.audio.source`.

use std::{cell::RefCell, rc::Rc, time::Duration};

use pipewire as pw;
use pw::{
    metadata::{Metadata, MetadataListener},
    types::ObjectType,
};

/// The metadata object WirePlumber keeps its defaults in.
const METADATA_OBJECT: &str = "default";

/// Its key for the default capture node (`{"name":"alsa_input.…"}`).
const DEFAULT_SOURCE_KEY: &str = "default.audio.source";

/// How long to wait for the metadata before falling back to cpal's own idea
/// of the default.
const TIMEOUT: Duration = Duration::from_millis(250);

/// The node PipeWire routes new capture streams to, or `None` when PipeWire
/// is unreachable or does not answer within [`TIMEOUT`].
pub(crate) fn default_source_node() -> Option<String> {
    pw::init();

    let mainloop = pw::main_loop::MainLoopRc::new(None).ok()?;
    let context = pw::context::ContextRc::new(&mainloop, None).ok()?;
    let core = context.connect_rc(None).ok()?;
    let registry = core.get_registry_rc().ok()?;

    let node: Rc<RefCell<Option<String>>> = Rc::new(RefCell::new(None));
    // The proxies and their listeners must outlive the main loop below.
    let bound: Rc<RefCell<Vec<(Metadata, MetadataListener)>>> = Rc::new(RefCell::new(Vec::new()));

    let _registry_listener = registry
        .add_listener_local()
        .global({
            let registry = registry.clone();
            let mainloop = mainloop.clone();
            let node = node.clone();
            let bound = bound.clone();
            move |global| {
                let is_default_metadata = global.type_ == ObjectType::Metadata
                    && global.props.is_some_and(|props| {
                        props
                            .get("metadata.name")
                            .is_some_and(|name| name == METADATA_OBJECT)
                    });
                if !is_default_metadata {
                    return;
                }

                let Ok(metadata) = registry.bind::<Metadata, _>(global) else {
                    return;
                };
                let listener = metadata
                    .add_listener_local()
                    .property({
                        let mainloop = mainloop.clone();
                        let node = node.clone();
                        move |_, key, _, value| {
                            if key == Some(DEFAULT_SOURCE_KEY)
                                && let Some(name) = value.and_then(node_name)
                            {
                                *node.borrow_mut() = Some(name);
                                mainloop.quit();
                            }
                            0
                        }
                    })
                    .register();
                bound.borrow_mut().push((metadata, listener));
            }
        })
        .register();

    // Without WirePlumber the metadata never arrives; do not block the caller
    // on a daemon that will not answer.
    let timer = mainloop.loop_().add_timer({
        let mainloop = mainloop.clone();
        move |_| mainloop.quit()
    });
    let _ = timer.update_timer(Some(TIMEOUT), None);

    mainloop.run();

    node.borrow_mut().take()
}

/// The `name` field of a metadata value such as `{"name":"alsa_input.…"}`.
fn node_name(value: &str) -> Option<String> {
    let name = value.split(r#""name":""#).nth(1)?.split('"').next()?;
    (!name.is_empty()).then(|| name.to_owned())
}
