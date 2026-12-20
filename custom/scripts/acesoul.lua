--Ace♡Soul and the Alia Terra: helpers shared by every card in the two archetypes
if not AceSoul then
	AceSoul={}
end
SET_ACE_SOUL=0xfa3
SET_ALIA_TERRA=0xfa4
CARD_ACE_SOUL_SALOME=912000301
CARD_ASHA_ALIA_TERRA=912000303
CARD_ACE_SOUL_MORDANE=912000314

--an "Ace♡Soul" or "Alia Terra" card
function AceSoul.IsArch(c)
	return c:IsSetCard(SET_ACE_SOUL) or c:IsSetCard(SET_ALIA_TERRA)
end
function AceSoul.IsArchMonster(c)
	return AceSoul.IsArch(c) and c:IsMonster()
end
--a Spell/Trap that mentions "Ace♡Soul"
function AceSoul.Mentions(c)
	return c:IsSpellTrap() and c:ListsArchetype(SET_ACE_SOUL)
end
function AceSoul.IsZombie(c)
	return c:IsRace(RACE_ZOMBIE)
end
function AceSoul.IsSoulFusion(c)
	return c:IsSetCard(SET_ACE_SOUL) and c:IsType(TYPE_FUSION)
end

--"you cannot Special Summon from the Extra Deck for the rest of this turn, except Zombie monsters"
function AceSoul.ZombieLock(e,tp)
	local c=e:GetHandler()
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e1:SetCode(EFFECT_CANNOT_SPECIAL_SUMMON)
	e1:SetTargetRange(1,0)
	e1:SetTarget(function(_,sc) return sc:IsLocation(LOCATION_EXTRA) and not sc:IsRace(RACE_ZOMBIE) end)
	e1:SetReset(RESET_PHASE|PHASE_END)
	Duel.RegisterEffect(e1,tp)
	aux.addTempLizardCheck(c,tp,function(_,sc) return not sc:IsOriginalRace(RACE_ZOMBIE) end)
end

--"If this card is Normal or Special Summoned"
function AceSoul.AddSummonTrigger(c,e1)
	e1:SetCode(EVENT_SUMMON_SUCCESS)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e2)
end

--"you can Special Summon this card (from your hand). You can only Special Summon ... once per turn this way."
function AceSoul.AddSummonProc(c,id,condition)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetCode(EFFECT_SPSUMMON_PROC)
	e1:SetProperty(EFFECT_FLAG_UNCOPYABLE)
	e1:SetRange(LOCATION_HAND)
	e1:SetCountLimit(1,{id,0},EFFECT_COUNT_CODE_OATH)
	e1:SetCondition(function(e,c)
		if c==nil then return true end
		local tp=c:GetControler()
		return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and condition(tp)
	end)
	c:RegisterEffect(e1)
	return e1
end

--"If this card is sent to the GY as material for an "Alia Terra" or "Ace♡Soul" monster"
function AceSoul.ArchMaterialCon(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	local rc=c:GetReasonCard()
	return c:IsLocation(LOCATION_GRAVE) and r&(REASON_FUSION|REASON_SYNCHRO|REASON_XYZ|REASON_LINK)~=0 and rc and AceSoul.IsArch(rc)
end

--Search a card from the Deck
function AceSoul.Search(tp,filter,loc)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_ATOHAND)
	local g=Duel.SelectMatchingCard(tp,aux.NecroValleyFilter(filter),tp,loc or LOCATION_DECK,0,1,1,nil)
	if #g>0 and Duel.SendtoHand(g,nil,REASON_EFFECT)>0 then
		Duel.ConfirmCards(1-tp,g)
		return g:GetFirst()
	end
	return nil
end
--Send a card from the Deck to the GY
function AceSoul.Mill(tp,filter)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOGRAVE)
	local g=Duel.SelectMatchingCard(tp,filter,tp,LOCATION_DECK,0,1,1,nil)
	return #g>0 and Duel.SendtoGrave(g,REASON_EFFECT)>0
end
function AceSoul.MillFilter(c)
	return AceSoul.IsArchMonster(c) and c:IsAbleToGrave()
end

--Fusion Summon fc from the Extra Deck, using exactly the cards in mg: the ones on the field go to the GY,
--the ones in the GY are banished. Used by Grimnath and Eldritch Grimnath.
function AceSoul.CanFuseWith(fc,e,tp,mg,fieldcard)
	return AceSoul.IsZombie(fc) and fc:IsType(TYPE_FUSION) and fc:CheckFusionMaterial(mg,nil,PLAYER_NONE)
		and fc:IsCanBeSpecialSummoned(e,SUMMON_TYPE_FUSION,tp,false,false) and Duel.GetLocationCountFromEx(tp,tp,fieldcard,fc)>0
end
function AceSoul.FuseExact(e,tp,mg,fusfilter)
	local fieldcard=mg:Filter(Card.IsOnField,nil)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local fc=Duel.SelectMatchingCard(tp,function(sc) return fusfilter(sc) and AceSoul.CanFuseWith(sc,e,tp,mg,fieldcard) end,tp,LOCATION_EXTRA,0,1,1,nil):GetFirst()
	if not fc then return nil end
	fc:SetMaterial(mg)
	local gy=mg:Filter(Card.IsLocation,nil,LOCATION_GRAVE)
	local rest=mg:Clone() rest:Sub(gy)
	if #rest>0 then Duel.SendtoGrave(rest,REASON_EFFECT|REASON_MATERIAL|REASON_FUSION) end
	if #gy>0 then Duel.Remove(gy,POS_FACEUP,REASON_EFFECT|REASON_MATERIAL|REASON_FUSION) end
	Duel.BreakEffect()
	if Duel.SpecialSummon(fc,SUMMON_TYPE_FUSION,tp,tp,false,false,POS_FACEUP)>0 then
		fc:CompleteProcedure()
		return fc
	end
	return nil
end
