import { catalogModule, semesterModules } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { RowGroup } from "../../ui/RowGroup";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { DenseRow } from "../../ui/DenseRow";
import { moduleShort, moduleTitle } from "../model/modules";
import { useNow } from "../model/useNow";
import { useCodeBlock } from "./useCodeBlock";

/**
 * Karteikarten before the first deck, the first thing every new student sees here: a row per module of this semester that makes
 * its deck with one tap (named after the module, linked to it) and opens it (left without a card, it goes again), then "Anderer Stapel" for a deck of the student's
 * own naming; then the two ways to bring cards along (another app's export into a new deck, or the Obsidian vault with its
 * learning progress), each saying where from. The rows say what to do, so no sentence explains it (Philip's iPad photo 12.11.:
 * one sentence, a button and two rows left two thirds of the page blank).
 */
export function DecksEmpty({ onCreate, onImport, onOpen }: { onCreate: () => void; onImport: () => void; onOpen: (deckId: string, draft: boolean) => void }) {
  const { study, timetable } = useSnapshot();
  const actions = useActions();
  const { categories } = useTheme();
  const codeBlock = useCodeBlock();
  const { today } = useNow();
  const { gap } = useLayout();
  const [making, setMaking] = useState(false);
  const modules = semesterModules(study, today, timetable).filter((code) => catalogModule(study.catalog, code));
  const make = async (code: string) => {
    if (making) return;
    setMaking(true);
    try {
      // A draft: left without a card, the deck goes again (`DeckScreen`).
      onOpen(await actions.addDeck({ title: moduleTitle(study.catalog, code), moduleCode: code }), true);
    } finally {
      setMaking(false);
    }
  };
  return (
    <View style={{ gap }}>
      <RowGroup>
        {modules.map((code) => (
          <DenseRow
            key={code}
            title={moduleShort(study.catalog, code)}
            block={codeBlock(code)}
            meta="Stapel anlegen"
            end={{ kind: "chevron" }}
            onPress={() => void make(code)}
          />
        ))}
        <DenseRow
          title={modules.length ? "Anderer Stapel" : "Neuer Stapel"}
          meta="Name und Modul wählen"
          block={{ symbol: "plus", color: categories.learning }}
          end={{ kind: "chevron" }}
          onPress={onCreate}
        />
      </RowGroup>
      <RowGroup label="Karten mitbringen">
        <DenseRow
          title="Aus Anki, Quizlet oder Text"
          meta="Neuer Stapel, dann Datei oder Text einfügen"
          block={{ symbol: "square.and.arrow.down", color: categories.learning }}
          end={{ kind: "chevron" }}
          onPress={onImport}
        />
        <DenseRow
          title="Aus Obsidian übernehmen"
          meta="Stapel und Lernstand aus Studium Autopilot EcoBA"
          block={{ symbol: "arrow.right.doc.on.clipboard", color: categories.learning }}
          end={{ kind: "chevron" }}
          onPress={() => router.push({ pathname: "/import", params: { obsidian: "1" } })}
        />
      </RowGroup>
    </View>
  );
}
