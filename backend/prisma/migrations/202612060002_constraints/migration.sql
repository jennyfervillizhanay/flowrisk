ALTER TABLE "RiskAssessment" ADD CONSTRAINT "risk_probability_range" CHECK (probability BETWEEN 1 AND 5), ADD CONSTRAINT "risk_impact_range" CHECK (impact BETWEEN 1 AND 5);
ALTER TABLE "Asset" ADD CONSTRAINT "asset_criticality_range" CHECK (criticality BETWEEN 1 AND 5);
ALTER TABLE "Dependency" ADD CONSTRAINT "edge_criticality_range" CHECK (criticality BETWEEN 1 AND 5), ADD CONSTRAINT "edge_no_self_loop" CHECK ("sourceId" <> "targetId");
ALTER TABLE "Scenario" ADD CONSTRAINT "scenario_probability_range" CHECK (probability BETWEEN 1 AND 5), ADD CONSTRAINT "scenario_impact_range" CHECK (impact BETWEEN 1 AND 5);
ALTER TABLE "ResponseAction" ADD CONSTRAINT "action_nonnegative_cost" CHECK (cost IS NULL OR cost >= 0);
