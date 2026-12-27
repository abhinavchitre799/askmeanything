import type { SceneName } from "./content";
import styles from "./home.module.css";

const SHOPFRONTS = ["Florist", "Dentist", "School"];
const WINDOWS = 60;

/** The building around the lit window: a shop, a street or an office tower. */
export function SceneTop({ scene }: { scene: SceneName }) {
  if (scene === "shop") {
    return (
      <div className={styles.shopTop} aria-hidden="true">
        <div className={styles.awning} />
        <div className={styles.closed}>Closed</div>
      </div>
    );
  }
  if (scene === "street") {
    return (
      <div className={styles.street} aria-hidden="true">
        {SHOPFRONTS.map((name, i) => (
          <div key={name} className={styles.shopfront} data-tone={i}>
            <div className={styles.awning} />
            <span>{name}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={styles.tower} aria-hidden="true">
      {Array.from({ length: WINDOWS }, (_, i) => (
        // A fixed scatter, so the server and browser draw the same windows.
        <i key={i} data-lit={(i * 7 + (i % 5) * 3) % 11 < 3} />
      ))}
    </div>
  );
}

/** Puts the film in its building, with light spilling onto the ground. */
export function Building({
  scene,
  children,
}: {
  scene: SceneName;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.building}>
      <SceneTop scene={scene} />
      {children}
      <div className={styles.spill} aria-hidden="true" />
    </div>
  );
}
