use anyhow::Result;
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
        system_fonts::query_all()
            .iter()
            .map(|font| Instance::new(SystemFont { name: font.clone() }))
            .collect()
    }
}
