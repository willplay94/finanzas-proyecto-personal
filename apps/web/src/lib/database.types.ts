export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      categorias_gasto: {
        Row: {
          activa: boolean | null
          color: string | null
          icono: string | null
          id: string
          nombre: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean | null
          color?: string | null
          icono?: string | null
          id?: string
          nombre?: string | null
          user_id?: string | null
        }
        Update: {
          activa?: boolean | null
          color?: string | null
          icono?: string | null
          id?: string
          nombre?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      categorias_ingreso: {
        Row: {
          activa: boolean | null
          color: string | null
          icono: string | null
          id: string
          nombre: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean | null
          color?: string | null
          icono?: string | null
          id?: string
          nombre?: string | null
          user_id?: string | null
        }
        Update: {
          activa?: boolean | null
          color?: string | null
          icono?: string | null
          id?: string
          nombre?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      chat_conversaciones: {
        Row: {
          created_at: string | null
          id: string
          modelo: string | null
          titulo: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          modelo?: string | null
          titulo?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          modelo?: string | null
          titulo?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      chat_mensajes: {
        Row: {
          contenido: string | null
          conversacion_id: string
          created_at: string | null
          id: string
          rol: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contenido?: string | null
          conversacion_id: string
          created_at?: string | null
          id?: string
          rol: string
          user_id: string
        }
        Update: {
          contenido?: string | null
          conversacion_id?: string
          created_at?: string | null
          id?: string
          rol?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_mensajes_conversacion_id_fkey"
            columns: ["conversacion_id"]
            isOneToOne: false
            referencedRelation: "chat_conversaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      config_gastos_fijos: {
        Row: {
          created_at: string | null
          cuotas: string | null
          gastos_con_tarjeta: string | null
          id: string
          monto: number | null
          nombre: string
          prioridad: string | null
          tipo_de_gasto: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          cuotas?: string | null
          gastos_con_tarjeta?: string | null
          id?: string
          monto?: number | null
          nombre: string
          prioridad?: string | null
          tipo_de_gasto?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string | null
          cuotas?: string | null
          gastos_con_tarjeta?: string | null
          id?: string
          monto?: number | null
          nombre?: string
          prioridad?: string | null
          tipo_de_gasto?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      config_ingresos_fijos: {
        Row: {
          created_at: string | null
          id: string
          monto: number | null
          nombre: string
          tipo_de_ingreso: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          monto?: number | null
          nombre: string
          tipo_de_ingreso?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          monto?: number | null
          nombre?: string
          tipo_de_ingreso?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      gastos: {
        Row: {
          anio_periodo: number | null
          created_at: string | null
          cuotas: string | null
          es_duplicado: boolean | null
          fecha_gasto: string | null
          gasto_anual_id: string | null
          gasto_fijo_variable: string | null
          gastos_con_tarjeta: string | null
          id: string
          mes_periodo: number | null
          monto: number | null
          nombre: string | null
          notas: string | null
          prioridad: string | null
          recaudado_pagado: boolean | null
          tipo_de_gasto: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anio_periodo?: number | null
          created_at?: string | null
          cuotas?: string | null
          es_duplicado?: boolean | null
          fecha_gasto?: string | null
          gasto_anual_id?: string | null
          gasto_fijo_variable?: string | null
          gastos_con_tarjeta?: string | null
          id?: string
          mes_periodo?: number | null
          monto?: number | null
          nombre?: string | null
          notas?: string | null
          prioridad?: string | null
          recaudado_pagado?: boolean | null
          tipo_de_gasto?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          anio_periodo?: number | null
          created_at?: string | null
          cuotas?: string | null
          es_duplicado?: boolean | null
          fecha_gasto?: string | null
          gasto_anual_id?: string | null
          gasto_fijo_variable?: string | null
          gastos_con_tarjeta?: string | null
          id?: string
          mes_periodo?: number | null
          monto?: number | null
          nombre?: string | null
          notas?: string | null
          prioridad?: string | null
          recaudado_pagado?: boolean | null
          tipo_de_gasto?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastos_gasto_anual_id_fkey"
            columns: ["gasto_anual_id"]
            isOneToOne: false
            referencedRelation: "gastos_anuales"
            referencedColumns: ["id"]
          },
        ]
      }
      gastos_anuales: {
        Row: {
          created_at: string | null
          fecha_vencimiento: string | null
          id: string
          monto_total: number
          nombre: string
          notas: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fecha_vencimiento?: string | null
          id?: string
          monto_total?: number
          nombre: string
          notas?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          fecha_vencimiento?: string | null
          id?: string
          monto_total?: number
          nombre?: string
          notas?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      gastos_anuales_plan: {
        Row: {
          anio_periodo: number
          created_at: string | null
          gasto_anual_id: string
          id: string
          mes_periodo: number
          monto: number
        }
        ComputedFields: never
        Insert: {
          anio_periodo: number
          created_at?: string | null
          gasto_anual_id: string
          id?: string
          mes_periodo: number
          monto?: number
        }
        Update: {
          anio_periodo?: number
          created_at?: string | null
          gasto_anual_id?: string
          id?: string
          mes_periodo?: number
          monto?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastos_anuales_plan_gasto_anual_id_fkey"
            columns: ["gasto_anual_id"]
            isOneToOne: false
            referencedRelation: "gastos_anuales"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_uso_tokens: {
        Row: {
          created_at: string | null
          fuente: string
          id: string
          modelo: string | null
          tokens_input: number
          tokens_output: number
          tokens_total: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fuente?: string
          id?: string
          modelo?: string | null
          tokens_input?: number
          tokens_output?: number
          tokens_total?: never
          user_id: string
        }
        Update: {
          created_at?: string | null
          fuente?: string
          id?: string
          modelo?: string | null
          tokens_input?: number
          tokens_output?: number
          tokens_total?: never
          user_id?: string
        }
        Relationships: []
      }
      ingresos: {
        Row: {
          anio_periodo: number | null
          created_at: string | null
          es_duplicado: boolean | null
          fecha_ingreso: string | null
          id: string
          ingreso_fijo_variable: string | null
          mes_periodo: number | null
          monto: number | null
          nombre: string | null
          notas: string | null
          recaudado_pagado: boolean | null
          tipo_de_ingreso: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anio_periodo?: number | null
          created_at?: string | null
          es_duplicado?: boolean | null
          fecha_ingreso?: string | null
          id?: string
          ingreso_fijo_variable?: string | null
          mes_periodo?: number | null
          monto?: number | null
          nombre?: string | null
          notas?: string | null
          recaudado_pagado?: boolean | null
          tipo_de_ingreso?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          anio_periodo?: number | null
          created_at?: string | null
          es_duplicado?: boolean | null
          fecha_ingreso?: string | null
          id?: string
          ingreso_fijo_variable?: string | null
          mes_periodo?: number | null
          monto?: number | null
          nombre?: string | null
          notas?: string | null
          recaudado_pagado?: boolean | null
          tipo_de_ingreso?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      periodos: {
        Row: {
          anio: number
          created_at: string | null
          estado: string | null
          id: string
          mes: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anio: number
          created_at?: string | null
          estado?: string | null
          id?: string
          mes: number
          user_id?: string | null
        }
        Update: {
          anio?: number
          created_at?: string | null
          estado?: string | null
          id?: string
          mes?: number
          user_id?: string | null
        }
        Relationships: []
      }
      tarjetas: {
        Row: {
          activa: boolean | null
          banco: string | null
          dia_corte: number | null
          id: string
          nombre: string | null
          tipo: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean | null
          banco?: string | null
          dia_corte?: number | null
          id?: string
          nombre?: string | null
          tipo?: string | null
          user_id?: string | null
        }
        Update: {
          activa?: boolean | null
          banco?: string | null
          dia_corte?: number | null
          id?: string
          nombre?: string | null
          tipo?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      balance_mensual: {
        Args: { p_anio: number; p_mes: number; p_user_id: string }
        Returns: {
          balance: number
          gastos_fijos: number
          gastos_variables: number
          total_gastos: number
          total_gastos_sin_tarjeta: number
          total_gastos_tarjeta: number
          total_ingresos: number
        }[]
      }
      gastos_por_categoria: {
        Args: { p_anio: number; p_mes: number; p_user_id: string }
        Returns: {
          cantidad: number
          tipo: string
          total: number
        }[]
      }
      iniciar_nuevo_mes: {
        Args: { p_anio: number; p_mes: number; p_user_id: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
