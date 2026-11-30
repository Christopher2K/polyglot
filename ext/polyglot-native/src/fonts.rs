use font_loader::system_fonts;
use nsh_core::prelude::*;

#[class]
pub struct SystemFont {
    // id: String,
    pub name: String,
}

#[class]
impl SystemFont {
    // #[getter]
    // pub fn id(&self) -> String {
    //     self.id.clone()
    // }

    pub fn name(&self) -> String {
        self.name.clone()
    }
}

#[module]
pub struct Fonts;

#[module]
impl Fonts {
    pub fn get_system_fonts() -> Vec<Instance<SystemFont>> {
        // Hosts report aliases and duplicates (notably macOS and Windows), so
        // normalize the list before it reaches the picker.
        let mut names: Vec<String> = system_fonts::query_all()
            .into_iter()
            .filter(|name| !name.trim().is_empty())
            .collect();
        names.sort_unstable();
        names.dedup();
        names
            .into_iter()
            .map(|name| Instance::new(SystemFont { name }))
            .collect()
    }
}
