export interface Fournisseur {
  id: string
  nom: string
  contact?: string
  telephone?: string
  email?: string
  mode_commande?: string
  created_at: string
}

export interface Produit {
  id: string
  nom: string
  categorie: string
  sous_categorie?: string
  unite: string
  fournisseur_id?: string
  dernier_prix?: number
  prix_precedent?: number
  date_dernier_prix?: string
  seuil_alerte?: number
  conso_jour_moyenne?: number
  created_at: string
}

export interface Facture {
  id: string
  numero?: string
  date_facture: string
  fournisseur_id?: string
  fournisseur_nom?: string
  source?: string
  montant_ht?: number
  montant_ttc?: number
  fichier_url?: string
  est_doublon?: boolean
  statut?: string
  created_at: string
}

export interface LigneFacture {
  id: string
  facture_id: string
  produit_id?: string
  designation: string
  quantite: number
  unite?: string
  prix_unitaire: number
  montant_ht: number
  nb_pieces?: number
  prix_piece?: number
  created_at: string
}

export interface HistoriquePrix {
  id: string
  produit_id: string
  fournisseur_id: string
  prix: number
  date_prix?: string
  facture_id?: string
  created_at: string
}

export interface AlertePrix {
  id: string
  produit_id: string
  fournisseur_id: string
  ancien_prix: number
  nouveau_prix: number
  variation_pct: number
  impact_mensuel?: number
  date_detection?: string
  vue: boolean
  created_at: string
}

export interface Vente {
  id: string
  produit_nom?: string
  categorie?: string
  mois?: string
  quantite?: number
  ca_ttc?: number
  prix_moyen?: number
  created_at: string
}

export interface Stock {
  id: string
  produit_id: string
  quantite: number
  date_maj: string
  source?: string
}

export interface Commande {
  id: string
  fournisseur_id: string
  date_commande: string
  statut?: string
  mode_envoi?: string
  message_envoye?: string
  created_at: string
}

export interface LigneCommande {
  id: string
  commande_id: string
  produit_id?: string
  quantite_suggeree?: number
  quantite_commandee?: number
  prix_estime?: number
  created_at: string
}
