export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      broken_edges: {
        Row: {
          broken_at: string
          confidence: number
          dependent_id: string
          id: string
          prerequisite_id: string
          scc_size: number
        }
        Insert: {
          broken_at?: string
          confidence: number
          dependent_id: string
          id?: string
          prerequisite_id: string
          scc_size: number
        }
        Update: {
          broken_at?: string
          confidence?: number
          dependent_id?: string
          id?: string
          prerequisite_id?: string
          scc_size?: number
        }
        Relationships: [
          {
            foreignKeyName: "broken_edges_dependent_id_fkey"
            columns: ["dependent_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broken_edges_prerequisite_id_fkey"
            columns: ["prerequisite_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      chunk_embeddings: {
        Row: {
          chunk_id: string
          embedding: string
          model: string
        }
        Insert: {
          chunk_id: string
          embedding: string
          model: string
        }
        Update: {
          chunk_id?: string
          embedding?: string
          model?: string
        }
        Relationships: [
          {
            foreignKeyName: "chunk_embeddings_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: true
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
        ]
      }
      chunks: {
        Row: {
          char_end: number
          char_start: number
          code_density: number | null
          content_hash: string
          document_id: string
          exposition: Database["public"]["Enums"]["exposition_style"] | null
          has_diagrams: boolean | null
          id: string
          language: string | null
          math_density: number | null
          ordinal: number
          page_end: number | null
          page_start: number | null
          reading_level: number | null
          section_id: string | null
          strategy: Database["public"]["Enums"]["chunk_strategy"]
          text: string
          token_count: number
        }
        Insert: {
          char_end: number
          char_start: number
          code_density?: number | null
          content_hash: string
          document_id: string
          exposition?: Database["public"]["Enums"]["exposition_style"] | null
          has_diagrams?: boolean | null
          id?: string
          language?: string | null
          math_density?: number | null
          ordinal: number
          page_end?: number | null
          page_start?: number | null
          reading_level?: number | null
          section_id?: string | null
          strategy: Database["public"]["Enums"]["chunk_strategy"]
          text: string
          token_count: number
        }
        Update: {
          char_end?: number
          char_start?: number
          code_density?: number | null
          content_hash?: string
          document_id?: string
          exposition?: Database["public"]["Enums"]["exposition_style"] | null
          has_diagrams?: boolean | null
          id?: string
          language?: string | null
          math_density?: number | null
          ordinal?: number
          page_end?: number | null
          page_start?: number | null
          reading_level?: number | null
          section_id?: string | null
          strategy?: Database["public"]["Enums"]["chunk_strategy"]
          text?: string
          token_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunks_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_aliases: {
        Row: {
          alias: string
          concept_id: string
        }
        Insert: {
          alias: string
          concept_id: string
        }
        Update: {
          alias?: string
          concept_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_aliases_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_edges: {
        Row: {
          confidence: number
          dependent_id: string
          evidence_chunk_id: string | null
          id: string
          prerequisite_id: string
          source: Database["public"]["Enums"]["edge_source"]
        }
        Insert: {
          confidence: number
          dependent_id: string
          evidence_chunk_id?: string | null
          id?: string
          prerequisite_id: string
          source: Database["public"]["Enums"]["edge_source"]
        }
        Update: {
          confidence?: number
          dependent_id?: string
          evidence_chunk_id?: string | null
          id?: string
          prerequisite_id?: string
          source?: Database["public"]["Enums"]["edge_source"]
        }
        Relationships: [
          {
            foreignKeyName: "concept_edges_dependent_id_fkey"
            columns: ["dependent_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_edges_evidence_chunk_id_fkey"
            columns: ["evidence_chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_edges_prerequisite_id_fkey"
            columns: ["prerequisite_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_embeddings: {
        Row: {
          concept_id: string
          embedding: string
          model: string
        }
        Insert: {
          concept_id: string
          embedding: string
          model: string
        }
        Update: {
          concept_id?: string
          embedding?: string
          model?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_embeddings_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: true
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_mastery: {
        Row: {
          concept_id: string
          evidence: Json | null
          level: number
          updated_at: string
          user_id: string
        }
        Insert: {
          concept_id: string
          evidence?: Json | null
          level: number
          updated_at?: string
          user_id: string
        }
        Update: {
          concept_id?: string
          evidence?: Json | null
          level?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_mastery_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_merge_reviews: {
        Row: {
          id: string
          member_count: number
          proposed_canonical_name: string
          proposed_definition: string
          proposed_domain: string | null
          raw_concept_ids: string[]
          resolution_version: string
          reviewed_at: string | null
          reviewer_note: string | null
          status: Database["public"]["Enums"]["review_status"]
        }
        Insert: {
          id?: string
          member_count: number
          proposed_canonical_name: string
          proposed_definition: string
          proposed_domain?: string | null
          raw_concept_ids: string[]
          resolution_version: string
          reviewed_at?: string | null
          reviewer_note?: string | null
          status?: Database["public"]["Enums"]["review_status"]
        }
        Update: {
          id?: string
          member_count?: number
          proposed_canonical_name?: string
          proposed_definition?: string
          proposed_domain?: string | null
          raw_concept_ids?: string[]
          resolution_version?: string
          reviewed_at?: string | null
          reviewer_note?: string | null
          status?: Database["public"]["Enums"]["review_status"]
        }
        Relationships: []
      }
      concept_teachings: {
        Row: {
          chunk_id: string
          concept_id: string
          cost_tokens: number
          quality: number | null
          role: Database["public"]["Enums"]["teaching_role"]
        }
        Insert: {
          chunk_id: string
          concept_id: string
          cost_tokens: number
          quality?: number | null
          role: Database["public"]["Enums"]["teaching_role"]
        }
        Update: {
          chunk_id?: string
          concept_id?: string
          cost_tokens?: number
          quality?: number | null
          role?: Database["public"]["Enums"]["teaching_role"]
        }
        Relationships: [
          {
            foreignKeyName: "concept_teachings_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_teachings_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concepts: {
        Row: {
          canonical_name: string
          definition: string
          depth: number | null
          domain: string | null
          first_taught_chunk_id: string | null
          foundation_size: number | null
          id: string
          resolution_version: string
          topic_id: string | null
        }
        Insert: {
          canonical_name: string
          definition: string
          depth?: number | null
          domain?: string | null
          first_taught_chunk_id?: string | null
          foundation_size?: number | null
          id?: string
          resolution_version: string
          topic_id?: string | null
        }
        Update: {
          canonical_name?: string
          definition?: string
          depth?: number | null
          domain?: string | null
          first_taught_chunk_id?: string | null
          foundation_size?: number | null
          id?: string
          resolution_version?: string
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "concepts_first_taught_chunk_id_fkey"
            columns: ["first_taught_chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concepts_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          content_hash: string
          id: string
          kind: Database["public"]["Enums"]["source_kind"]
          parsed_at: string
          parser_version: string
          source_uri: string
          work_id: string | null
        }
        Insert: {
          content_hash: string
          id?: string
          kind: Database["public"]["Enums"]["source_kind"]
          parsed_at?: string
          parser_version: string
          source_uri: string
          work_id?: string | null
        }
        Update: {
          content_hash?: string
          id?: string
          kind?: Database["public"]["Enums"]["source_kind"]
          parsed_at?: string
          parser_version?: string
          source_uri?: string
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      flashcard_concepts: {
        Row: {
          concept_id: string
          flashcard_id: string
        }
        Insert: {
          concept_id: string
          flashcard_id: string
        }
        Update: {
          concept_id?: string
          flashcard_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_concepts_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flashcard_concepts_flashcard_id_fkey"
            columns: ["flashcard_id"]
            isOneToOne: false
            referencedRelation: "flashcards"
            referencedColumns: ["id"]
          },
        ]
      }
      flashcards: {
        Row: {
          answer: string
          chunk_id: string
          id: string
          kind: Database["public"]["Enums"]["card_kind"]
          model: string
          prompt_version: string
          question: string
        }
        Insert: {
          answer: string
          chunk_id: string
          id?: string
          kind: Database["public"]["Enums"]["card_kind"]
          model: string
          prompt_version: string
          question: string
        }
        Update: {
          answer?: string
          chunk_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["card_kind"]
          model?: string
          prompt_version?: string
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_accommodations: {
        Row: {
          kind: Database["public"]["Enums"]["accommodation_kind"]
          source: Database["public"]["Enums"]["profile_source"]
          user_id: string
          value: Json | null
        }
        Insert: {
          kind: Database["public"]["Enums"]["accommodation_kind"]
          source: Database["public"]["Enums"]["profile_source"]
          user_id: string
          value?: Json | null
        }
        Update: {
          kind?: Database["public"]["Enums"]["accommodation_kind"]
          source?: Database["public"]["Enums"]["profile_source"]
          user_id?: string
          value?: Json | null
        }
        Relationships: []
      }
      learner_aptitudes: {
        Row: {
          dimension: Database["public"]["Enums"]["aptitude_dimension"]
          level: number
          source: Database["public"]["Enums"]["profile_source"]
          user_id: string
        }
        Insert: {
          dimension: Database["public"]["Enums"]["aptitude_dimension"]
          level: number
          source: Database["public"]["Enums"]["profile_source"]
          user_id: string
        }
        Update: {
          dimension?: Database["public"]["Enums"]["aptitude_dimension"]
          level?: number
          source?: Database["public"]["Enums"]["profile_source"]
          user_id?: string
        }
        Relationships: []
      }
      learner_profiles: {
        Row: {
          interests: string[]
          languages: string[]
          user_id: string
        }
        Insert: {
          interests?: string[]
          languages?: string[]
          user_id: string
        }
        Update: {
          interests?: string[]
          languages?: string[]
          user_id?: string
        }
        Relationships: []
      }
      pipeline_runs: {
        Row: {
          document_id: string | null
          error: Json | null
          finished_at: string | null
          id: string
          input_hash: string
          model: string | null
          prompt_version: string | null
          stage: Database["public"]["Enums"]["pipeline_stage"]
          started_at: string
          status: Database["public"]["Enums"]["run_status"]
          tokens_in: number | null
          tokens_out: number | null
        }
        Insert: {
          document_id?: string | null
          error?: Json | null
          finished_at?: string | null
          id?: string
          input_hash: string
          model?: string | null
          prompt_version?: string | null
          stage: Database["public"]["Enums"]["pipeline_stage"]
          started_at?: string
          status: Database["public"]["Enums"]["run_status"]
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          document_id?: string | null
          error?: Json | null
          finished_at?: string | null
          id?: string
          input_hash?: string
          model?: string | null
          prompt_version?: string | null
          stage?: Database["public"]["Enums"]["pipeline_stage"]
          started_at?: string
          status?: Database["public"]["Enums"]["run_status"]
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_runs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_concept_embeddings: {
        Row: {
          embedding: string
          model: string
          raw_concept_id: string
        }
        Insert: {
          embedding: string
          model: string
          raw_concept_id: string
        }
        Update: {
          embedding?: string
          model?: string
          raw_concept_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "raw_concept_embeddings_raw_concept_id_fkey"
            columns: ["raw_concept_id"]
            isOneToOne: true
            referencedRelation: "raw_concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_concepts: {
        Row: {
          assumes: string[]
          chunk_id: string
          concept_id: string | null
          definition: string
          extracted_at: string
          id: string
          model: string
          name: string
          prompt_version: string
        }
        Insert: {
          assumes?: string[]
          chunk_id: string
          concept_id?: string | null
          definition: string
          extracted_at?: string
          id?: string
          model: string
          name: string
          prompt_version: string
        }
        Update: {
          assumes?: string[]
          chunk_id?: string
          concept_id?: string | null
          definition?: string
          extracted_at?: string
          id?: string
          model?: string
          name?: string
          prompt_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "raw_concepts_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raw_concepts_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      sections: {
        Row: {
          depth: number
          document_id: string
          id: string
          ordinal: number
          origin: Database["public"]["Enums"]["section_origin"]
          parent_id: string | null
          title: string
        }
        Insert: {
          depth?: number
          document_id: string
          id?: string
          ordinal: number
          origin: Database["public"]["Enums"]["section_origin"]
          parent_id?: string | null
          title: string
        }
        Update: {
          depth?: number
          document_id?: string
          id?: string
          ordinal?: number
          origin?: Database["public"]["Enums"]["section_origin"]
          parent_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sections_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sections_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_concepts: {
        Row: {
          concept_id: string
          stage_id: string
        }
        Insert: {
          concept_id: string
          stage_id: string
        }
        Update: {
          concept_id?: string
          stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_concepts_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_concepts_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_prereqs: {
        Row: {
          prerequisite_stage_id: string
          stage_id: string
        }
        Insert: {
          prerequisite_stage_id: string
          stage_id: string
        }
        Update: {
          prerequisite_stage_id?: string
          stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_prereqs_prerequisite_stage_id_fkey"
            columns: ["prerequisite_stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_prereqs_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
        ]
      }
      stages: {
        Row: {
          chunk_end: number
          chunk_start: number
          document_id: string
          id: string
          ordinal: number
          page_end: number | null
          page_start: number | null
          section_id: string | null
          title: string
        }
        Insert: {
          chunk_end: number
          chunk_start: number
          document_id: string
          id?: string
          ordinal: number
          page_end?: number | null
          page_start?: number | null
          section_id?: string | null
          title: string
        }
        Update: {
          chunk_end?: number
          chunk_start?: number
          document_id?: string
          id?: string
          ordinal?: number
          page_end?: number | null
          page_start?: number | null
          section_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "stages_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stages_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          description: string | null
          id: string
          name: string
          ordinal: number | null
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          ordinal?: number | null
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          ordinal?: number | null
        }
        Relationships: []
      }
      works: {
        Row: {
          authors: string[]
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["work_kind"]
          page_count: number | null
          stated_difficulty: Database["public"]["Enums"]["difficulty"] | null
          subjects: string[]
          summary: string | null
          title: string
        }
        Insert: {
          authors?: string[]
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["work_kind"]
          page_count?: number | null
          stated_difficulty?: Database["public"]["Enums"]["difficulty"] | null
          subjects?: string[]
          summary?: string | null
          title: string
        }
        Update: {
          authors?: string[]
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["work_kind"]
          page_count?: number | null
          stated_difficulty?: Database["public"]["Enums"]["difficulty"] | null
          subjects?: string[]
          summary?: string | null
          title?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      uuid_generate_v1: { Args: never; Returns: string }
      uuid_generate_v1mc: { Args: never; Returns: string }
      uuid_generate_v3: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_generate_v4: { Args: never; Returns: string }
      uuid_generate_v5: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_nil: { Args: never; Returns: string }
      uuid_ns_dns: { Args: never; Returns: string }
      uuid_ns_oid: { Args: never; Returns: string }
      uuid_ns_url: { Args: never; Returns: string }
      uuid_ns_x500: { Args: never; Returns: string }
    }
    Enums: {
      accommodation_kind:
        | "audio_input"
        | "audio_output"
        | "extended_time"
        | "high_spacing"
        | "short_chunks"
        | "plain_language"
        | "captions"
      aptitude_dimension: "numeric" | "verbal" | "spatial" | "code"
      card_kind: "recall" | "definition" | "application"
      chunk_strategy: "canonical_section" | "semantic_split" | "fixed_window"
      difficulty: "beginner" | "intermediate" | "advanced" | "expert"
      edge_source: "llm_assumes" | "document_order" | "manual"
      exposition_style:
        | "formal"
        | "analogy"
        | "worked_example"
        | "visual"
        | "narrative"
      pipeline_stage:
        | "parse"
        | "segment"
        | "traits"
        | "extract"
        | "resolve"
        | "edges"
        | "cluster"
        | "cards"
        | "assemble"
      profile_source: "self_declared" | "observed"
      review_status: "pending" | "approved" | "rejected"
      run_status: "running" | "complete" | "failed" | "partial"
      section_origin: "canonical" | "synthetic"
      source_kind: "epub" | "pdf" | "markdown" | "html"
      teaching_role: "introduces" | "develops" | "applies" | "assumes"
      work_kind: "book" | "paper" | "course" | "article"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      accommodation_kind: [
        "audio_input",
        "audio_output",
        "extended_time",
        "high_spacing",
        "short_chunks",
        "plain_language",
        "captions",
      ],
      aptitude_dimension: ["numeric", "verbal", "spatial", "code"],
      card_kind: ["recall", "definition", "application"],
      chunk_strategy: ["canonical_section", "semantic_split", "fixed_window"],
      difficulty: ["beginner", "intermediate", "advanced", "expert"],
      edge_source: ["llm_assumes", "document_order", "manual"],
      exposition_style: [
        "formal",
        "analogy",
        "worked_example",
        "visual",
        "narrative",
      ],
      pipeline_stage: [
        "parse",
        "segment",
        "traits",
        "extract",
        "resolve",
        "edges",
        "cluster",
        "cards",
        "assemble",
      ],
      profile_source: ["self_declared", "observed"],
      review_status: ["pending", "approved", "rejected"],
      run_status: ["running", "complete", "failed", "partial"],
      section_origin: ["canonical", "synthetic"],
      source_kind: ["epub", "pdf", "markdown", "html"],
      teaching_role: ["introduces", "develops", "applies", "assumes"],
      work_kind: ["book", "paper", "course", "article"],
    },
  },
} as const

