import type { ComponentType } from "react";
import { Header, TabBar } from "./components/Header";
import { Empty } from "./components/ui";
import { D } from "./data/results";
import { GLOBAL_TABS, VARIANT_TABS, VLABEL, type TabId } from "./lib/constants";
import { ReviewProvider } from "./state/Review";
import { useViewer, ViewerProvider } from "./state/ViewerState";
import { CodigoTab } from "./tabs/codigo/CodigoTab";
import { CompararTab } from "./tabs/comparar/CompararTab";
import { FigurasTab } from "./tabs/figuras/FigurasTab";
import { HallazgosTab } from "./tabs/hallazgos/HallazgosTab";
import { MetodologiaTab } from "./tabs/metodologia/MetodologiaTab";
import { PresentacionTab } from "./tabs/presentacion/PresentacionTab";
import { ResumenTab } from "./tabs/resumen/ResumenTab";
import { SembradoTab } from "./tabs/sembrado/SembradoTab";

const TAB_VIEWS: Record<TabId, ComponentType> = {
  resumen: ResumenTab,
  hallazgos: HallazgosTab,
  comparar: CompararTab,
  codigo: CodigoTab,
  sembrado: SembradoTab,
  figuras: FigurasTab,
  metodologia: MetodologiaTab,
  presentacion: PresentacionTab,
};

export function App() {
  if (!D.projects.length)
    return (
      <main className="app-main">
        <Empty>No hay datos. Ejecuta scripts/build_results.py.</Empty>
      </main>
    );
  return (
    <ViewerProvider>
      <ReviewProvider>
        <Header />
        <TabBar />
        <main className="app-main">
          <TabContent />
        </main>
      </ReviewProvider>
    </ViewerProvider>
  );
}

function TabContent() {
  const { state, project, runs } = useViewer();
  const View = TAB_VIEWS[state.tab];
  // Metodología y Presentación no dependen del proyecto seleccionado.
  if (!GLOBAL_TABS.includes(state.tab)) {
    if (!project.runs.length) return <Empty>Este proyecto aún no tiene auditorías.</Empty>;
    if (!runs.length && VARIANT_TABS.includes(state.tab))
      return <Empty>{`Aún no hay auditorías «${VLABEL[state.variant].toLowerCase()}» para este proyecto.`}</Empty>;
  }
  // La clave reinicia el estado local de la pestaña al cambiar de proyecto o variante.
  return GLOBAL_TABS.includes(state.tab) ? <View /> : <View key={`${state.project}/${state.variant}`} />;
}
