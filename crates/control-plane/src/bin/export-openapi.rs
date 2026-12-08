fn main() {
    let spec = kepler_control_plane::openapi::spec();
    println!(
        "{}",
        serde_json::to_string_pretty(&spec).expect("failed to serialize the OpenAPI document")
    );
}
